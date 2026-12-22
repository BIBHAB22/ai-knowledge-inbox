import { existsSync } from "node:fs";
import { pino } from "pino";
import { createAiProvider } from "./ai/index.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";
import { createPageFetcher } from "./ingestion/pageFetcher.ts";

const config = loadConfig();
const logger = pino({ level: config.logLevel });
const db = openDatabase(config.databasePath);

const { app, ingestion } = createApp({
  db,
  ai: createAiProvider(config.ai),
  fetchPage: createPageFetcher(),
  logger,
  webDistPath: existsSync(config.webDistPath) ? config.webDistPath : undefined,
});

if (config.ai.provider === "offline") {
  logger.warn(
    { event: "offline_mode" },
    "no AI key: using keyword matching and quoted answers. Set GEMINI_API_KEY or OPENAI_API_KEY for real RAG",
  );
}

try {
  await ingestion.reindexStaleItems(logger);
} catch (error) {
  // Starting anyway would leave older items silently missing from every answer.
  const reason = error instanceof Error ? error.message : "Unknown error.";
  logger.fatal({ event: "reindex_failed", err: error }, `could not re-embed saved items: ${reason}`);
  process.exit(1);
}

const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    logger.fatal({ event: "startup_failed", err: error }, "could not start the server");
    process.exit(1);
  }
  logger.info(
    { event: "server_started", port: config.port, aiProvider: config.ai.provider },
    `listening on http://${config.host}:${config.port}`,
  );
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info({ event: "server_stopping", signal }, "shutting down");
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
