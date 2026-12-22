import request from "supertest";
import { describe, expect, it } from "vitest";
import { createOfflineProvider } from "../src/ai/offlineProvider.ts";
import type { AiProvider } from "../src/ai/types.ts";
import { openDatabase } from "../src/db/database.ts";
import { AppError } from "../src/errors.ts";
import { createTestApp, silentLogger, startServer } from "./helpers.ts";

const note = (content: string) => ({ sourceType: "note", content });

describe("POST /ingest and GET /items", () => {
  it("saves notes and lists the newest first", async () => {
    const { app } = createTestApp();
    const created = await request(app).post("/ingest").send(note("First note\nwith detail")).expect(201);
    await request(app).post("/ingest").send(note("Second note")).expect(201);

    expect(created.body.item).toMatchObject({
      sourceType: "note",
      title: "First note",
      url: null,
      preview: "First note\nwith detail",
      chunkCount: 1,
    });
    const { body } = await request(app).get("/items").expect(200);
    expect(body.items.map((item: any) => item.title)).toEqual(["Second note", "First note"]);
    expect(body.items[1]).toEqual(created.body.item);
  });

  it("fetches and saves a URL", async () => {
    const url = await startServer((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end("<title>Otters</title><p>Otters hold hands while sleeping.</p>");
    });
    const { app } = createTestApp();
    const { body } = await request(app).post("/ingest").send({ sourceType: "url", url }).expect(201);
    expect(body.item).toMatchObject({
      sourceType: "url",
      title: "Otters",
      url,
      preview: "Otters hold hands while sleeping.",
    });
  });

  it.each([
    ["no body", undefined],
    ["an unknown source type", { sourceType: "pdf", content: "x" }],
    ["a blank note", note("   ")],
    ["a malformed URL", { sourceType: "url", url: "not a url" }],
    ["a non-http URL", { sourceType: "url", url: "file:///etc/passwd" }],
  ])("rejects %s with 400", async (_name, body) => {
    const response = await request(createTestApp().app).post("/ingest").send(body).expect(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      requestId: response.headers["x-request-id"],
    });
  });

  it("saves nothing when embedding fails", async () => {
    const offline = createOfflineProvider();
    const ai: AiProvider = {
      ...offline,
      embedder: {
        ...offline.embedder,
        embed: () => Promise.reject(new AppError(503, "AI_PROVIDER_UNAVAILABLE", "down")),
      },
    };
    const { app } = createTestApp({ ai });
    await request(app).post("/ingest").send(note("Hello")).expect(503);
    expect((await request(app).get("/items")).body.items).toEqual([]);
  });
});

describe("POST /query", () => {
  it("answers from the relevant item and cites it", async () => {
    const { app } = createTestApp();
    await request(app).post("/ingest").send(note("The office wifi password is on the fridge."));
    await request(app).post("/ingest").send(note("Sourdough needs a twelve hour rise."));

    const { body } = await request(app)
      .post("/query")
      .send({ question: "Where is the wifi password?" })
      .expect(200);
    expect(body.answer).toBe("The office wifi password is on the fridge. [1]");
    expect(body.sources).toHaveLength(1);
    expect(body.sources[0]).toMatchObject({
      citation: 1,
      cited: true,
      sourceType: "note",
      snippet: "The office wifi password is on the fridge.",
    });
  });

  it("returns a null answer, without calling the LLM, when nothing is relevant", async () => {
    const ai: AiProvider = {
      ...createOfflineProvider(),
      answerGenerator: {
        model: "must-not-run",
        generateAnswer: () => Promise.reject(new Error("LLM was called")),
      },
    };
    const { app } = createTestApp({ ai });
    await request(app).post("/ingest").send(note("Sourdough needs a twelve hour rise."));
    const { body } = await request(app).post("/query").send({ question: "wifi password?" }).expect(200);
    expect(body).toEqual({ answer: null, sources: [] });
  });

  it("returns at most topK sources", async () => {
    const { app } = createTestApp();
    for (const n of [1, 2, 3]) await request(app).post("/ingest").send(note(`Penguin fact ${n}`));
    const { body } = await request(app).post("/query").send({ question: "penguin", topK: 2 });
    expect(body.sources).toHaveLength(2);
  });

  it.each([{}, { question: " " }, { question: "ok", topK: 0 }])("rejects %j with 400", async (body) => {
    await request(createTestApp().app).post("/query").send(body).expect(400);
  });
});

describe("changing the embedding model", () => {
  it("reindexes existing items so they stay searchable", async () => {
    const db = openDatabase(":memory:");
    await request(createTestApp({ db }).app).post("/ingest").send(note("Penguins cannot fly."));

    const offline = createOfflineProvider();
    const ai = { ...offline, embedder: { ...offline.embedder, model: "another-model" } };
    const { app, ingestion } = createTestApp({ db, ai });
    const ask = () => request(app).post("/query").send({ question: "penguins" });

    expect((await ask()).body.answer).toBeNull();
    await ingestion.reindexStaleItems(silentLogger);
    expect((await ask()).body.answer).toContain("Penguins cannot fly.");
  });
});

describe("error responses", () => {
  it("handles malformed JSON, oversized bodies and unknown routes", async () => {
    const { app } = createTestApp();
    const post = (body: string) =>
      request(app).post("/ingest").set("content-type", "application/json").send(body);

    expect((await post("{oops").expect(400)).body.error.code).toBe("INVALID_JSON");
    expect((await post(JSON.stringify(note("x".repeat(1_100_000)))).expect(413)).body.error.code).toBe(
      "PAYLOAD_TOO_LARGE",
    );
    expect((await request(app).get("/nope").expect(404)).body.error.code).toBe("NOT_FOUND");
  });

  it("hides the details of unexpected errors", async () => {
    const { app } = createTestApp({
      fetchPage: () => Promise.reject(new Error("secret internals")),
    });
    const { body } = await request(app)
      .post("/ingest")
      .send({ sourceType: "url", url: "https://example.com" })
      .expect(500);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});
