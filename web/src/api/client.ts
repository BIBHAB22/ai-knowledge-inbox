import type {
  ErrorResponse,
  HealthResponse,
  IngestRequest,
  IngestResponse,
  ItemsResponse,
  QueryRequest,
  QueryResponse,
} from "../../../server/src/http/contract.ts";

export type { IngestRequest, Item, QueryResponse, Source } from "../../../server/src/http/contract.ts";

export const api = {
  ingest: (body: IngestRequest) => request<IngestResponse>("/ingest", body),
  listItems: () => request<ItemsResponse>("/items"),
  query: (body: QueryRequest) => request<QueryResponse>("/query", body),
  health: () => request<HealthResponse>("/health"),
};

/** Sends a POST when there is a body, otherwise a GET. */
async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the server. Is it running?");
  }

  if (!response.ok) {
    // The body is not our error shape if a proxy answered, e.g. when the API is down.
    const failure = (await response.json().catch(() => null)) as ErrorResponse | null;
    throw new Error(failure?.error?.message ?? `The server is unavailable (HTTP ${response.status}).`);
  }
  return (await response.json()) as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
