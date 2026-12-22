import type { Item, SourceType } from "../http/contract.ts";
import type { Db } from "./database.ts";
import type { EmbeddedChunk, VectorStore } from "./vectorStore.ts";

const PREVIEW_LENGTH = 200;

export interface StoredItem {
  id: string;
  sourceType: SourceType;
  title: string;
  url: string | null;
  content: string;
  createdAt: string;
}

export class ItemRepository {
  readonly #db: Db;
  readonly #vectors: VectorStore;

  constructor(db: Db, vectors: VectorStore) {
    this.#db = db;
    this.#vectors = vectors;
  }

  /** Saves an item and its chunks together, so an item is never listed but unsearchable. */
  insert(item: StoredItem, chunks: EmbeddedChunk[], embeddingModel: string): void {
    this.#db.transaction(() => {
      this.#db
        .prepare(
          `INSERT INTO items (id, source_type, title, url, content, created_at)
           VALUES (@id, @sourceType, @title, @url, @content, @createdAt)`,
        )
        .run(item);
      this.#vectors.replaceForItem(item.id, chunks, embeddingModel);
    })();
  }

  list(): Item[] {
    return this.#db
      .prepare<[number], Item>(
        `SELECT id, source_type AS sourceType, title, url,
                substr(content, 1, ?) AS preview,
                (SELECT count(*) FROM chunks WHERE item_id = items.id) AS chunkCount,
                created_at AS createdAt
         FROM items
         ORDER BY created_at DESC, rowid DESC`,
      )
      .all(PREVIEW_LENGTH);
  }

  /** Items whose chunks were embedded by a model other than the given one. */
  listNotEmbeddedWith(embeddingModel: string): StoredItem[] {
    return this.#db
      .prepare<[string], StoredItem>(
        `SELECT id, source_type AS sourceType, title, url, content, created_at AS createdAt
         FROM items
         WHERE NOT EXISTS (
           SELECT 1 FROM chunks WHERE item_id = items.id AND embedding_model = ?
         )`,
      )
      .all(embeddingModel);
  }
}

export function toItem(stored: StoredItem, chunkCount: number): Item {
  const { content, ...rest } = stored;
  return { ...rest, preview: content.slice(0, PREVIEW_LENGTH), chunkCount };
}
