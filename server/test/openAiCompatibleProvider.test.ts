import { json } from "node:stream/consumers";
import { describe, expect, it } from "vitest";
import { createOpenAiCompatibleProvider } from "../src/ai/openAiCompatibleProvider.ts";
import { startServer } from "./helpers.ts";

/** Runs the real SDK against a local server that mimics the OpenAI API. */
async function createProvider(
  respond: (path: string, body: any) => { status?: number; body: unknown },
) {
  const baseUrl = await startServer(async (req, res) => {
    const result = respond(req.url!, await json(req));
    res.writeHead(result.status ?? 200, { "content-type": "application/json", "retry-after-ms": "1" });
    res.end(JSON.stringify(result.body));
  });
  return createOpenAiCompatibleProvider({
    provider: "gemini",
    apiKey: "test",
    baseUrl,
    embeddingModel: "embed",
    chatModel: "chat",
    minScore: 0.5,
    reasoningEffort: "low",
  });
}

describe("OpenAI-compatible provider", () => {
  it("batches embeddings and keeps them in order", async () => {
    const batchSizes: number[] = [];
    const { embedder } = await createProvider((_path, { input }) => {
      batchSizes.push(input.length);
      return {
        body: { data: input.map((text: string, index: number) => ({ index, embedding: [Number(text)] })) },
      };
    });
    const vectors = await embedder.embed(Array.from({ length: 250 }, (_, i) => String(i)));
    expect(batchSizes).toEqual([100, 100, 50]);
    expect(vectors.map(([n]) => n)).toEqual(Array.from({ length: 250 }, (_, i) => i));
  });

  it("sends numbered sources and the question to the chat model", async () => {
    let request: any;
    const { answerGenerator } = await createProvider((path, body) => {
      request = { path, ...body };
      return { body: { choices: [{ message: { role: "assistant", content: " Blue [1]. " } }] } };
    });
    const answer = await answerGenerator.generateAnswer("What colour?", [
      { title: "Sky", text: "The sky is blue." },
    ]);
    expect(answer).toBe("Blue [1].");
    expect(request.path).toBe("/chat/completions");
    expect(request.model).toBe("chat");
    expect(request.reasoning_effort).toBe("low");
    expect(request.messages[1].content).toContain("[1] Sky\nThe sky is blue.");
    expect(request.messages[1].content).toContain("Question: What colour?");
  });

  it.each([
    [401, { status: 502, code: "AI_PROVIDER_ERROR" }],
    [400, { status: 502, code: "AI_PROVIDER_ERROR" }],
    [429, { status: 429, code: "AI_PROVIDER_RATE_LIMITED" }],
    [500, { status: 503, code: "AI_PROVIDER_UNAVAILABLE" }],
  ])("maps HTTP %i to a clear error", async (status, expected) => {
    const { embedder } = await createProvider(() => ({ status, body: { error: { message: "no" } } }));
    await expect(embedder.embed(["text"])).rejects.toMatchObject(expected);
  });

  it("recognises Gemini's 400 response to a bad API key", async () => {
    const { embedder } = await createProvider(() => ({
      status: 400,
      body: { error: { code: 400, message: "Please pass a valid API key" } },
    }));
    await expect(embedder.embed(["text"])).rejects.toThrow("Check the API key");
  });

  it("rejects a merged embedding for several texts", async () => {
    const { embedder } = await createProvider(() => ({
      body: { data: [{ index: 0, embedding: [1] }] },
    }));
    await expect(embedder.embed(["a", "b"])).rejects.toMatchObject({ code: "AI_PROVIDER_ERROR" });
  });
});
