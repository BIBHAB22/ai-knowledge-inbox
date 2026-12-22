import type { Logger } from "pino";
import type { AnswerGenerator, Embedder } from "../ai/types.ts";
import type { VectorStore } from "../db/vectorStore.ts";
import type { QueryRequest, QueryResponse } from "../http/contract.ts";
import { resolveCitations } from "./citations.ts";

export const DEFAULT_TOP_K = 5;

interface Dependencies {
  vectors: VectorStore;
  embedder: Embedder;
  answerGenerator: AnswerGenerator;
}

export class QueryService {
  readonly #deps: Dependencies;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  async answer(
    { question, topK = DEFAULT_TOP_K }: QueryRequest,
    log: Logger,
  ): Promise<QueryResponse> {
    const { vectors, embedder, answerGenerator } = this.#deps;
    const startedAt = performance.now();

    const [embedding] = await embedder.embed([question]);
    const matches = vectors.search(embedding!, {
      embeddingModel: embedder.model,
      minScore: embedder.minScore,
      topK,
    });
    const retrievedAt = performance.now();
    const retrieval = {
      topK,
      matches: matches.map(({ itemId, score }) => ({ itemId, score: roundScore(score) })),
      retrievalMs: Math.round(retrievedAt - startedAt),
    };

    // With nothing to ground an answer in, calling the LLM only invites a made-up one.
    if (matches.length === 0) {
      log.info({ event: "query_no_match", ...retrieval }, "query matched nothing");
      return { answer: null, sources: [] };
    }

    const rawAnswer = await answerGenerator.generateAnswer(question, matches);
    const { answer, cited, invalid } = resolveCitations(rawAnswer, matches.length);
    if (invalid.length > 0) {
      log.warn({ event: "invalid_citations", invalid }, "answer cited sources that do not exist");
    }

    log.info(
      {
        event: "query_answered",
        ...retrieval,
        generationMs: Math.round(performance.now() - retrievedAt),
        chatModel: answerGenerator.model,
        cited: [...cited],
      },
      "query answered",
    );

    return {
      answer,
      sources: matches.map(({ text, score, ...item }, i) => ({
        citation: i + 1,
        cited: cited.has(i + 1),
        ...item,
        snippet: text,
        score: roundScore(score),
      })),
    };
  }
}

function roundScore(score: number): number {
  return Math.round(score * 1000) / 1000;
}
