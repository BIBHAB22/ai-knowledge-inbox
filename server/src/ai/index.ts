import type { AiConfig } from "../config.ts";
import { createGeminiProvider } from "./geminiProvider.ts";
import { createOfflineProvider } from "./offlineProvider.ts";
import type { AiProvider } from "./types.ts";

export function createAiProvider(config: AiConfig): AiProvider {
  return config.provider === "offline" ? createOfflineProvider() : createGeminiProvider(config);
}
