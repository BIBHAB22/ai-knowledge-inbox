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
  AI_PROVIDER: z.enum(["gemini", "offline"]).optional(),
  GEMINI_API_KEY: optionalString,
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GEMINI_CHAT_MODEL: z.string().default("gemini-3.5-flash-lite"),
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
      provider: "gemini";
      apiKey: string;
      baseUrl: string;
      embeddingModel: string;
      chatModel: string;
      /** Similarity scores are spread differently per model, so the cutoff is too. */
      minScore: number;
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

/** Uses AI_PROVIDER if set, otherwise Gemini when its key is set. */
function resolveAiConfig(env: Env): AiConfig {
  const provider = env.AI_PROVIDER ?? (env.GEMINI_API_KEY ? "gemini" : "offline");

  switch (provider) {
    case "gemini":
      return {
        provider,
        apiKey: requireKey("GEMINI_API_KEY", env.GEMINI_API_KEY),
        // Gemini's OpenAI-compatible endpoint, called through the openai SDK.
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        embeddingModel: env.GEMINI_EMBEDDING_MODEL,
        chatModel: env.GEMINI_CHAT_MODEL,
        // Measured: unrelated questions scored up to 0.51, correct matches 0.65 and above.
        minScore: 0.6,
      };
    case "offline":
      return { provider };
  }
}

function requireKey(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Gemini mode needs ${name}. Add it to .env.`);
  return value;
}
