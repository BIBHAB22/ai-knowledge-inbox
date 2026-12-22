import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

/** `KEY=` in an env file means "not set", not "set to an empty string". */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const envSchema = z.object({
  AI_PROVIDER: z.enum(["gemini", "openai", "offline"]).optional(),
  GEMINI_API_KEY: optionalString,
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GEMINI_CHAT_MODEL: z.string().default("gemini-3.5-flash-lite"),
  OPENAI_API_KEY: optionalString,
  OPENAI_BASE_URL: optionalString,
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-6-luna"),
  /** Local only by default, because the API has no authentication. */
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3001),
  DATABASE_PATH: z.string().default("./server/data/inbox.db"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
});

type Env = z.infer<typeof envSchema>;

export type AiConfig =
  | { provider: "offline" }
  | {
      provider: "gemini" | "openai";
      apiKey: string;
      /** Undefined means the OpenAI default. */
      baseUrl: string | undefined;
      embeddingModel: string;
      chatModel: string;
      /** Similarity scores are spread differently per model, so the cutoff is too. */
      minScore: number;
      /**
       * Answering from a few given passages needs little reasoning, and the default
       * level made larger Gemini models take over 30 seconds. Undefined leaves the server default,
       * for OpenAI-compatible servers that may not accept the setting.
       */
      reasoningEffort: "low" | undefined;
    };

export function loadConfig() {
  const envFile = path.join(REPO_ROOT, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }

  const env = parsed.data;
  return {
    ai: resolveAiConfig(env),
    host: env.HOST,
    port: env.PORT,
    databasePath: path.resolve(REPO_ROOT, env.DATABASE_PATH),
    webDistPath: path.join(REPO_ROOT, "web/dist"),
    logLevel: env.LOG_LEVEL,
  };
}

/** Uses AI_PROVIDER if set, otherwise whichever provider has a key. */
function resolveAiConfig(env: Env): AiConfig {
  const provider =
    env.AI_PROVIDER ??
    (env.GEMINI_API_KEY ? "gemini" : env.OPENAI_API_KEY ? "openai" : "offline");

  switch (provider) {
    case "gemini":
      return {
        provider,
        apiKey: requireKey("GEMINI_API_KEY", env.GEMINI_API_KEY),
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        embeddingModel: env.GEMINI_EMBEDDING_MODEL,
        chatModel: env.GEMINI_CHAT_MODEL,
        // Measured: unrelated questions scored up to 0.51, correct matches 0.65 and above.
        minScore: 0.6,
        reasoningEffort: "low",
      };
    case "openai":
      return {
        provider,
        apiKey: requireKey("OPENAI_API_KEY", env.OPENAI_API_KEY),
        baseUrl: env.OPENAI_BASE_URL,
        embeddingModel: env.OPENAI_EMBEDDING_MODEL,
        chatModel: env.OPENAI_CHAT_MODEL,
        minScore: 0.2,
        reasoningEffort: env.OPENAI_BASE_URL ? undefined : "low",
      };
    case "offline":
      return { provider };
  }
}

function requireKey(name: string, value: string | undefined): string {
  if (!value) throw new Error(`The selected AI provider needs ${name}. Add it to .env.`);
  return value;
}
