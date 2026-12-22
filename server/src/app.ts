import express, { type Express } from "express";
import type { Logger } from "pino";
import type { AiProvider } from "./ai/types.ts";
import type { Db } from "./db/database.ts";
import { ItemRepository } from "./db/itemRepository.ts";
import { VectorStore } from "./db/vectorStore.ts";
import { errorHandler, notFoundHandler } from "./http/errorHandler.ts";
import { requestLogger } from "./http/requestLogger.ts";
import { createRoutes } from "./http/routes.ts";
import { IngestionService } from "./ingestion/ingestionService.ts";
import type { PageFetcher } from "./ingestion/pageFetcher.ts";
import { QueryService } from "./rag/queryService.ts";

export interface AppDependencies {
  db: Db;
  ai: AiProvider;
  fetchPage: PageFetcher;
  logger: Logger;
  /** Folder with the built web app. Leave out to serve only the API. */
  webDistPath?: string;
}

/** Wires the app together without opening a port, so tests can drive it directly. */
export function createApp({ db, ai, fetchPage, logger, webDistPath }: AppDependencies): {
  app: Express;
  ingestion: IngestionService;
} {
  const vectors = new VectorStore(db);
  const items = new ItemRepository(db, vectors);
  const ingestion = new IngestionService({ items, vectors, embedder: ai.embedder, fetchPage });
  const queries = new QueryService({ vectors, ...ai });

  const app = express();
  app.disable("x-powered-by");
  app.use(requestLogger(logger));
  app.use(express.json({ limit: "1mb" }));
  app.use(createRoutes({ items, ingestion, queries, aiProviderName: ai.name }));
  if (webDistPath) app.use(express.static(webDistPath));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, ingestion };
}
