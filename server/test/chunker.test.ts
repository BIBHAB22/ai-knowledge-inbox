import { describe, expect, it } from "vitest";
import { chunkText } from "../src/ingestion/chunker.ts";

const sentences = (count: number) =>
  Array.from({ length: count }, (_, i) => `This is sentence number ${i} of the text.`);

describe("chunkText", () => {
  it("keeps short text as a single, unchanged chunk", () => {
    expect(chunkText("First paragraph.\n\nSecond paragraph.")).toEqual([
      "First paragraph.\n\nSecond paragraph.",
    ]);
  });

  it("returns nothing for blank text", () => {
    expect(chunkText(" \n\n ")).toEqual([]);
  });

  it("splits on sentence boundaries, within the limit, losing nothing", () => {
    const input = sentences(60);
    const chunks = chunkText(input.join(" "), { maxLength: 300, overlap: 60 });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(300);
      expect(chunk).toMatch(/^This is .*text\.$/s);
    }
    for (const sentence of input) expect(chunks.some((c) => c.includes(sentence))).toBe(true);
  });

  it("repeats the last sentence of a chunk at the start of the next", () => {
    const [first, second] = chunkText(sentences(20).join(" "), { maxLength: 300, overlap: 60 });
    const lastSentence = first!.match(/This is sentence number \d+ of the text\.$/)![0];
    expect(second!.startsWith(lastSentence)).toBe(true);
  });

  it("breaks up text with no sentence or word boundaries", () => {
    const chunks = chunkText("x".repeat(2500), { maxLength: 1000, overlap: 150 });
    expect(chunks.map((c) => c.length)).toEqual([1000, 1000, 500]);
  });
});
