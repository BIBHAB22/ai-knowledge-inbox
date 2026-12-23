import OpenAI from "openai";
import type { AiConfig } from "../config.ts";
import { AppError } from "../errors.ts";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt.ts";
import type { AiProvider } from "./types.ts";

/** Gemini accepts at most 100 texts per request. */
const EMBEDDING_BATCH_SIZE = 100;
/** Generous, because a request that times out still counts against the quota. */
const REQUEST_TIMEOUT_MS = 60_000;

type GeminiConfig = Extract<AiConfig, { provider: "gemini" }>;

/**
 * Calls Gemini through its OpenAI-compatible endpoint, which lets the well-tested
 * openai SDK handle requests, timeouts and retries.
 */
export function createGeminiProvider(options: GeminiConfig): AiProvider {
  const client = new OpenAI({
    apiKey: options.apiKey,
    baseURL: options.baseUrl,
    timeout: REQUEST_TIMEOUT_MS,
    // The SDK backs off and retries on 429, 5xx and network errors. Each attempt counts
    // against the provider's quota, and free tiers can be as small as 20 requests a day.
    maxRetries: 1,
  });

  return {
    name: options.provider,
    embedder: {
      model: options.embeddingModel,
      minScore: options.minScore,
      async embed(texts) {
        const vectors: number[][] = [];
        for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
          const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
          const { data } = await callApi(() =>
            client.embeddings.create({
              model: options.embeddingModel,
              input: batch,
              encoding_format: "float",
            }),
          );
          if (data.length !== batch.length) {
            throw new AppError(502, "AI_PROVIDER_ERROR", "The AI provider returned incomplete data.");
          }
          vectors.push(...data.map((entry) => entry.embedding));
        }
        return vectors;
      },
    },
    answerGenerator: {
      model: options.chatModel,
      async generateAnswer(question, passages) {
        const completion = await callApi(() =>
          client.chat.completions.create({
            model: options.chatModel,
            // Answering from a few given passages needs little reasoning, and the default
            // level made larger Gemini models take over 30 seconds.
            reasoning_effort: "low",
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: buildUserPrompt(question, passages) },
            ],
          }),
        );
        const answer = completion.choices[0]?.message.content?.trim();
        if (!answer) {
          throw new AppError(502, "AI_PROVIDER_ERROR", "The AI provider returned an empty answer.");
        }
        return answer;
      },
    },
  };
}

/** Turns SDK errors into messages that tell the user what to do; the cause goes to the logs. */
async function callApi<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof OpenAI.APIError)) throw error;
    if (isCredentialError(error)) {
      throw new AppError(
        502,
        "AI_PROVIDER_ERROR",
        "The AI provider rejected the server's credentials. Check the API key in .env.",
        { cause: error },
      );
    }
    if (error.status === 429) {
      throw new AppError(
        429,
        "AI_PROVIDER_RATE_LIMITED",
        "The AI provider's rate limit or quota has been reached. Wait a minute and try again. If it keeps happening, the daily quota may be used up.",
        { cause: error },
      );
    }
    // No status means the provider was never reached, or timed out.
    if (error.status === undefined || error.status >= 500) {
      throw new AppError(
        503,
        "AI_PROVIDER_UNAVAILABLE",
        "The AI provider is unavailable or too slow right now. Try again shortly.",
        { cause: error },
      );
    }
    throw new AppError(502, "AI_PROVIDER_ERROR", "The AI provider rejected the request.", {
      cause: error,
    });
  }
}

/** Gemini reports a bad key as 400 rather than 401. */
function isCredentialError({ status, message }: InstanceType<typeof OpenAI.APIError>): boolean {
  return status === 401 || status === 403 || (status === 400 && /api key/i.test(message));
}
