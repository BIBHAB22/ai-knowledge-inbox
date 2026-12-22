import type { AiConfig } from "../config.ts";
import { createOfflineProvider } from "./offlineProvider.ts";
import { createOpenAiCompatibleProvider } from "./openAiCompatibleProvider.ts";
import type { AiProvider } from "./types.ts";

export function createAiProvider(config: AiConfig): AiProvider {
  return config.provider === "offline"
    ? createOfflineProvider()
    : createOpenAiCompatibleProvider(config);
}
