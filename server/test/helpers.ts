import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { pino } from "pino";
import { onTestFinished } from "vitest";
import { createOfflineProvider } from "../src/ai/offlineProvider.ts";
import { createApp, type AppDependencies } from "../src/app.ts";
import { openDatabase } from "../src/db/database.ts";
import { createPageFetcher } from "../src/ingestion/pageFetcher.ts";

export const silentLogger = pino({ level: "silent" });

export function createTestApp(overrides: Partial<AppDependencies> = {}) {
  return createApp({
    db: openDatabase(":memory:"),
    ai: createOfflineProvider(),
    fetchPage: createPageFetcher({ allowPrivateAddresses: true }),
    logger: silentLogger,
    ...overrides,
  });
}

/** Starts a throwaway local HTTP server and returns its base URL. */
export async function startServer(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
