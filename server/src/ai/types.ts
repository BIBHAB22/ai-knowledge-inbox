export interface Embedder {
  /** Stored with each vector, because vectors from different models are not comparable. */
  readonly model: string;
  /** Cosine similarity below which a chunk is treated as irrelevant. Differs per model. */
  readonly minScore: number;
  /** Returns one vector per text, in the same order. */
  embed(texts: string[]): Promise<number[][]>;
}

export interface Passage {
  title: string;
  text: string;
}

export interface AnswerGenerator {
  readonly model: string;
  /** Answers from the passages only, citing them as [1], [2]... in the order given. */
  generateAnswer(question: string, passages: Passage[]): Promise<string>;
}

export interface AiProvider {
  name: "gemini" | "openai" | "offline";
  embedder: Embedder;
  answerGenerator: AnswerGenerator;
}
