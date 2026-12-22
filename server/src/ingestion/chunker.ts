/**
 * Splits text into chunks of whole sentences, preferring paragraph boundaries.
 *
 * - ~1000 characters (~250 tokens) is big enough to hold a complete thought and
 *   small enough that one embedding still describes one topic.
 * - Consecutive chunks share up to ~150 characters of whole sentences, so a fact
 *   that spans a boundary is intact in at least one of them.
 *
 * See the README for the rationale.
 */
export interface ChunkOptions {
  maxLength: number;
  overlap: number;
}

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = { maxLength: 1000, overlap: 150 };

/** A sentence (or a piece of an oversized one) and the separator that precedes it. */
interface Unit {
  text: string;
  separator: "\n\n" | " ";
}

const sentenceSegmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

export function chunkText(text: string, options: ChunkOptions = DEFAULT_CHUNK_OPTIONS): string[] {
  const chunks: string[] = [];
  let current: Unit[] = [];

  for (const unit of splitIntoUnits(text, options.maxLength)) {
    if (current.length > 0 && joinedLength([...current, unit]) > options.maxLength) {
      chunks.push(join(current));
      current = takeOverlap(current, options.overlap);
      while (current.length > 0 && joinedLength([...current, unit]) > options.maxLength) {
        current.shift();
      }
    }
    current.push(unit);
  }

  if (current.length > 0) chunks.push(join(current));
  return chunks;
}

function splitIntoUnits(text: string, maxLength: number): Unit[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return paragraphs.flatMap((paragraph) =>
    [...sentenceSegmenter.segment(paragraph)]
      .map(({ segment }) => segment.trim())
      .filter(Boolean)
      .flatMap((sentence) => splitOversized(sentence, maxLength))
      .map((piece, index): Unit => ({ text: piece, separator: index === 0 ? "\n\n" : " " })),
  );
}

/** Breaks a sentence that cannot fit in one chunk, at a space where possible. */
function splitOversized(sentence: string, maxLength: number): string[] {
  const pieces: string[] = [];
  let rest = sentence;
  while (rest.length > maxLength) {
    const lastSpace = rest.lastIndexOf(" ", maxLength);
    const cut = lastSpace > 0 ? lastSpace : maxLength;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

function takeOverlap(units: Unit[], overlap: number): Unit[] {
  let start = units.length;
  while (start > 0 && joinedLength(units.slice(start - 1)) <= overlap) start--;
  return units.slice(start);
}

function join(units: Unit[]): string {
  return units.map((unit, i) => (i === 0 ? unit.text : unit.separator + unit.text)).join("");
}

function joinedLength(units: Unit[]): number {
  return units.reduce((sum, u, i) => sum + u.text.length + (i === 0 ? 0 : u.separator.length), 0);
}
