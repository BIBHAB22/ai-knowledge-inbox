/**
 * Wire types for the HTTP API. Types only, no imports, so the web app can
 * `import type` from here and both sides share a single definition.
 */
export type SourceType = "note" | "url";

export type IngestRequest =
  | { sourceType: "note"; content: string }
  | { sourceType: "url"; url: string };

export interface Item {
  id: string;
  sourceType: SourceType;
  title: string;
  /** Null for notes. */
  url: string | null;
  /** The start of the content; the full text is not sent in lists. */
  preview: string;
  chunkCount: number;
  createdAt: string;
}

export interface IngestResponse {
  item: Item;
}

export interface ItemsResponse {
  items: Item[];
}

export interface QueryRequest {
  question: string;
  /** Maximum number of chunks to retrieve. */
  topK?: number;
}

export interface Source {
  /** The number used for this source in the answer text, e.g. 1 for "[1]". */
  citation: number;
  /** False when the chunk was retrieved but the answer does not refer to it. */
  cited: boolean;
  itemId: string;
  sourceType: SourceType;
  title: string;
  url: string | null;
  snippet: string;
  /** Cosine similarity to the question. */
  score: number;
}

export interface QueryResponse {
  /** Null when nothing saved is relevant enough to answer from. */
  answer: string | null;
  sources: Source[];
}

export interface HealthResponse {
  status: "ok";
  aiProvider: "gemini" | "openai" | "offline";
}

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "NOT_FOUND"
  | "PAYLOAD_TOO_LARGE"
  | "URL_NOT_ALLOWED"
  | "URL_FETCH_FAILED"
  | "URL_FETCH_TIMEOUT"
  | "UNSUPPORTED_CONTENT"
  | "AI_PROVIDER_ERROR"
  | "AI_PROVIDER_RATE_LIMITED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    /** Matches `requestId` in the server logs. */
    requestId: string;
    details?: unknown;
  };
}
