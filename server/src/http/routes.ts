import { Router, type Request } from "express";
import type { z } from "zod";
import type { AiProvider } from "../ai/types.ts";
import type { ItemRepository } from "../db/itemRepository.ts";
import { AppError } from "../errors.ts";
import type { IngestionService } from "../ingestion/ingestionService.ts";
import type { QueryService } from "../rag/queryService.ts";
import type { HealthResponse, IngestResponse, ItemsResponse, QueryResponse } from "./contract.ts";
import { ingestRequestSchema, queryRequestSchema } from "./schemas.ts";

export interface RouteDependencies {
  items: ItemRepository;
  ingestion: IngestionService;
  queries: QueryService;
  aiProviderName: AiProvider["name"];
}

export function createRoutes({ items, ingestion, queries, aiProviderName }: RouteDependencies) {
  const router = Router();

  router.post("/ingest", async (req, res) => {
    const item = await ingestion.ingest(parseBody(ingestRequestSchema, req), req.log);
    res.status(201).json({ item } satisfies IngestResponse);
  });

  router.get("/items", (_req, res) => {
    res.json({ items: items.list() } satisfies ItemsResponse);
  });

  router.post("/query", async (req, res) => {
    const result = await queries.answer(parseBody(queryRequestSchema, req), req.log);
    res.json(result satisfies QueryResponse);
  });

  router.get("/health", (_req, res) => {
    res.json({ status: "ok", aiProvider: aiProviderName } satisfies HealthResponse);
  });

  return router;
}

function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const result = schema.safeParse(req.body);
  if (result.success) return result.data;

  const details = result.error.issues.map(({ path, message }) => ({
    field: path.join(".") || "body",
    message,
  }));
  const summary = details.map(({ field, message }) => `${field}: ${message}`).join("; ");
  throw new AppError(400, "VALIDATION_ERROR", summary, { details });
}
