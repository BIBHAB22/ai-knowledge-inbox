import { randomUUID } from "node:crypto";
import type { Logger } from "pino";
import type { Embedder } from "../ai/types.ts";
import { toItem, type ItemRepository, type StoredItem } from "../db/itemRepository.ts";
import type { EmbeddedChunk, VectorStore } from "../db/vectorStore.ts";
import type { IngestRequest, Item } from "../http/contract.ts";
import { chunkText } from "./chunker.ts";
import type { PageFetcher } from "./pageFetcher.ts";

const NOTE_TITLE_LENGTH = 80;

interface Dependencies {
  items: ItemRepository;
  vectors: VectorStore;
  embedder: Embedder;
  fetchPage: PageFetcher;
}

export class IngestionService {
  readonly #deps: Dependencies;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  /** All slow work happens before the write, so a failure leaves nothing behind. */
  async ingest(request: IngestRequest, log: Logger): Promise<Item> {
    const startedAt = performance.now();
    const stored: StoredItem = {
      id: randomUUID(),
      sourceType: request.sourceType,
      createdAt: new Date().toISOString(),
      ...(await this.#loadContent(request)),
    };
    const chunks = await this.#embedChunks(stored);
    this.#deps.items.insert(stored, chunks, this.#deps.embedder.model);

    log.info(
      {
        event: "item_ingested",
        itemId: stored.id,
        sourceType: stored.sourceType,
        contentLength: stored.content.length,
        chunkCount: chunks.length,
        embeddingModel: this.#deps.embedder.model,
        durationMs: Math.round(performance.now() - startedAt),
      },
      "item ingested",
    );
    return toItem(stored, chunks.length);
  }

  /**
   * Re-embeds items saved under a different embedding model. Without this,
   * switching models would silently make older items unsearchable.
   */
  async reindexStaleItems(log: Logger): Promise<void> {
    const { items, vectors, embedder } = this.#deps;
    const stale = items.listNotEmbeddedWith(embedder.model);
    if (stale.length === 0) return;

    log.info(
      { event: "reindex_started", itemCount: stale.length, embeddingModel: embedder.model },
      "embedding model changed, reindexing",
    );
    for (const item of stale) {
      vectors.replaceForItem(item.id, await this.#embedChunks(item), embedder.model);
    }
    log.info({ event: "reindex_finished", itemCount: stale.length }, "reindex finished");
  }

  async #loadContent(request: IngestRequest): Promise<Pick<StoredItem, "title" | "url" | "content">> {
    if (request.sourceType === "url") {
      return { url: request.url, ...(await this.#deps.fetchPage(request.url)) };
    }
    return { url: null, title: titleFromNote(request.content), content: request.content };
  }

  async #embedChunks(item: Pick<StoredItem, "title" | "content">): Promise<EmbeddedChunk[]> {
    const texts = chunkText(item.content);
    // The title gives context to a chunk from the middle of a page ("It was released in...").
    // Only the embedding sees it; the stored text stays as written.
    const embeddings = await this.#deps.embedder.embed(
      texts.map((text) => (text.startsWith(item.title) ? text : `${item.title}\n\n${text}`)),
    );
    return texts.map((text, i) => ({ text, embedding: embeddings[i]! }));
  }
}

function titleFromNote(content: string): string {
  const firstLine = content.split("\n", 1)[0]!.trim();
  return firstLine.length <= NOTE_TITLE_LENGTH
    ? firstLine
    : `${firstLine.slice(0, NOTE_TITLE_LENGTH - 1).trimEnd()}…`;
}
