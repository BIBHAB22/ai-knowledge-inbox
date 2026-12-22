import type { AiProvider, Passage } from "./types.ts";

/**
 * A deterministic stand-in that needs no key or network, used for trying the app
 * and for tests. It matches words, not meaning: "car" will not find "automobile",
 * and answers are sentences quoted from the sources rather than written by an LLM.
 */
const DIMENSIONS = 1024;
const MIN_SCORE = 0.1;
const MAX_QUOTES = 3;

const STOP_WORDS = new Set(
  `a about an and are as at be been but by can did do does for from had has have how i if in into is
   it its me my not of on or our should so tell than that the their them then there these they this
   to us was we were what when where which who why will with would you your`.split(/\s+/),
);

const sentenceSegmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

export function createOfflineProvider(): AiProvider {
  return {
    name: "offline",
    embedder: {
      model: "offline-hashed-words-v1",
      minScore: MIN_SCORE,
      embed: async (texts) => texts.map(embedWords),
    },
    answerGenerator: {
      model: "offline-extractive-v1",
      generateAnswer: async (question, passages) => quoteBestSentences(question, passages),
    },
  };
}

/** Hashes each word to a dimension; log-damped counts stop repeated words dominating. */
function embedWords(text: string): number[] {
  const counts = new Array<number>(DIMENSIONS).fill(0);
  for (const word of toWords(text)) counts[hash(word) % DIMENSIONS]!++;
  return counts.map((count) => Math.log1p(count));
}

function quoteBestSentences(question: string, passages: Passage[]): string {
  const questionWords = new Set(toWords(question));
  const candidates = passages.flatMap(({ text }, i) =>
    [...sentenceSegmenter.segment(text)].map(({ segment }) => ({
      quote: segment.trim().replace(/\s+/g, " "),
      citation: i + 1,
      matches: new Set(toWords(segment).filter((word) => questionWords.has(word))).size,
    })),
  );

  // Overlapping chunks repeat sentences, so keep only the first copy of each.
  const unique = [...new Map(candidates.toReversed().map((c) => [c.quote, c])).values()].toReversed();
  const best = unique.toSorted((a, b) => b.matches - a.matches)[0]?.matches ?? 0;
  const quotes = unique.filter((c) => best > 0 && c.matches === best).slice(0, MAX_QUOTES);

  // Only a title can have matched, e.g. a page whose title holds the search term.
  if (quotes.length === 0) return "The most relevant saved passage is [1].";
  return quotes.map(({ quote, citation }) => `${quote} [${citation}]`).join(" ");
}

function toWords(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter((word) => !STOP_WORDS.has(word)).map(stem);
}

/** Just enough stemming for "chunks" to match "chunk" and "deployed" to match "deploy". */
function stem(word: string): string {
  return word.length > 4 ? word.replace(/(ing|ed|es|s)$/, "") : word;
}

/** 32-bit FNV-1a. */
function hash(word: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) {
    value = Math.imul(value ^ word.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}
