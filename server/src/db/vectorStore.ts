import type { SourceType } from "../http/contract.ts";
import type { Db } from "./database.ts";

export interface EmbeddedChunk {
  text: string;
  embedding: number[];
}

export interface ChunkMatch {
  itemId: string;
  sourceType: SourceType;
  title: string;
  url: string | null;
  text: string;
  score: number;
}

interface VectorRow {
  rowid: number;
  embedding: Buffer;
}

/**
 * Exact nearest-neighbour search over embeddings stored as Float32 BLOBs.
 *
 * Vectors are normalised on write, so cosine similarity is a dot product.
 * Every search scans all chunks: simple and exact, and fast enough for a
 * personal inbox. The README covers when to replace it.
 */
export class VectorStore {
  readonly #db: Db;

  constructor(db: Db) {
    this.#db = db;
  }

  replaceForItem(itemId: string, chunks: EmbeddedChunk[], embeddingModel: string): void {
    const insert = this.#db.prepare(
      `INSERT INTO chunks (item_id, position, text, embedding, embedding_model)
       VALUES (?, ?, ?, ?, ?)`,
    );
    this.#db.transaction(() => {
      this.#db.prepare("DELETE FROM chunks WHERE item_id = ?").run(itemId);
      chunks.forEach((chunk, position) => {
        insert.run(itemId, position, chunk.text, toBlob(normalize(chunk.embedding)), embeddingModel);
      });
    })();
  }

  /** Returns up to `topK` chunks scoring at least `minScore`, best first. */
  search(
    queryEmbedding: number[],
    options: { embeddingModel: string; topK: number; minScore: number },
  ): ChunkMatch[] {
    const query = normalize(queryEmbedding);
    // Vectors from different models are not comparable, hence the model filter.
    const rows = this.#db
      .prepare<[string], VectorRow>("SELECT rowid, embedding FROM chunks WHERE embedding_model = ?")
      .iterate(options.embeddingModel);

    const scored: { rowid: number; score: number }[] = [];
    for (const row of rows) {
      const score = dotProduct(query, fromBlob(row.embedding));
      if (score >= options.minScore) scored.push({ rowid: row.rowid, score });
    }
    scored.sort((a, b) => b.score - a.score);

    const loadChunk = this.#db.prepare<[number], Omit<ChunkMatch, "score">>(
      `SELECT items.id AS itemId, source_type AS sourceType, title, url, chunks.text
       FROM chunks JOIN items ON items.id = chunks.item_id
       WHERE chunks.rowid = ?`,
    );
    return scored.slice(0, options.topK).flatMap(({ rowid, score }) => {
      const chunk = loadChunk.get(rowid);
      return chunk ? [{ ...chunk, score }] : [];
    });
  }
}

function normalize(vector: number[]): Float32Array {
  const length = Math.hypot(...vector) || 1;
  return Float32Array.from(vector, (value) => value / length);
}

function dotProduct(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(`Embedding size mismatch: ${a.length} vs ${b.length}`);
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

function toBlob(vector: Float32Array): Buffer {
  return Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength);
}

function fromBlob(blob: Buffer): Float32Array {
  // Copy first: a Float32Array view needs 4-byte alignment, which a Buffer does not promise.
  return new Float32Array(new Uint8Array(blob).buffer);
}
