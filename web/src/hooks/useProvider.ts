import { useEffect, useState } from "react";
import { api } from "../api/client.ts";
import type { HealthResponse } from "../../../server/src/http/contract.ts";

export type Provider = HealthResponse["aiProvider"];

/** Which AI provider the server uses, or null until known. */
export function useProvider(): Provider | null {
  const [provider, setProvider] = useState<Provider | null>(null);

  useEffect(() => {
    api.health().then(
      ({ aiProvider }) => setProvider(aiProvider),
      () => {}, // The item list already reports an unreachable server.
    );
  }, []);

  return provider;
}
