import { fetch, type Dispatcher, type Response } from "undici";
import { AppError } from "../errors.ts";
import { extractPage, type ExtractedPage } from "./pageExtractor.ts";
import { assertPublicIfLiteralIp, createPublicOnlyAgent } from "./safeAgent.ts";

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type PageFetcher = (url: string) => Promise<ExtractedPage>;

export interface PageFetcherOptions {
  timeoutMs?: number;
  /** Turns off SSRF protection. Only for tests that serve pages from localhost. */
  allowPrivateAddresses?: boolean;
}

export function createPageFetcher(options: PageFetcherOptions = {}): PageFetcher {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, allowPrivateAddresses = false } = options;
  const dispatcher = allowPrivateAddresses ? undefined : createPublicOnlyAgent();
  const checkUrl = allowPrivateAddresses ? () => {} : assertPublicIfLiteralIp;

  return async (url) => {
    // One deadline for the whole operation: redirects, headers and body.
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await followRedirects(new URL(url), { signal, dispatcher, checkUrl });
      const contentType = await assertReadable(response);
      return extractPage(await readBody(response), contentType, url);
    } catch (error) {
      throw toAppError(error);
    }
  };
}

/** Redirects are followed by hand so that every hop is checked, not just the first URL. */
async function followRedirects(
  startUrl: URL,
  request: { signal: AbortSignal; dispatcher?: Dispatcher; checkUrl: (url: URL) => void },
): Promise<Response> {
  let url = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new AppError(422, "URL_NOT_ALLOWED", "Only http and https URLs can be saved.");
    }
    request.checkUrl(url);

    const response = await fetch(url, {
      signal: request.signal,
      dispatcher: request.dispatcher,
      redirect: "manual",
      headers: {
        "user-agent": "ai-knowledge-inbox/1.0",
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
    });

    const location = response.headers.get("location");
    if (!REDIRECT_STATUSES.has(response.status) || !location) return response;
    await response.body?.cancel();
    url = new URL(location, url);
  }
  throw new AppError(502, "URL_FETCH_FAILED", "The page redirected too many times.");
}

async function assertReadable(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "text/html";
  const problem = !response.ok
    ? new AppError(502, "URL_FETCH_FAILED", `The page responded with HTTP ${response.status}.`)
    : !/^\s*(text\/html|application\/xhtml\+xml|text\/plain)/i.test(contentType)
      ? new AppError(
          422,
          "UNSUPPORTED_CONTENT",
          `Only web pages and plain text can be saved, not ${contentType.split(";")[0]}.`,
        )
      : null;
  if (problem) {
    await response.body?.cancel();
    throw problem;
  }
  return contentType;
}

/** Counts bytes while streaming, because Content-Length can be missing or wrong. */
async function readBody(response: Response): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of response.body ?? []) {
    size += part.byteLength;
    if (size > MAX_BYTES) {
      throw new AppError(422, "UNSUPPORTED_CONTENT", "The page is larger than the 5 MB limit.");
    }
    parts.push(part);
  }
  return Buffer.concat(parts);
}

function toAppError(error: unknown): AppError {
  // undici wraps connection errors, including the one from our DNS lookup, in `cause`.
  for (let e: unknown = error; e instanceof Error; e = e.cause) {
    if (e instanceof AppError) return e;
    if (e.name === "TimeoutError") {
      return new AppError(504, "URL_FETCH_TIMEOUT", "The page took too long to respond.", {
        cause: error,
      });
    }
  }
  return new AppError(502, "URL_FETCH_FAILED", "The page could not be reached. Check the URL.", {
    cause: error,
  });
}
