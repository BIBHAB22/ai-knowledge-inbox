import { useEffect, useState } from "react";
import { api } from "../api/client.ts";

/** True when the server runs without an LLM, so the UI can say so. */
export function useIsOffline(): boolean {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    api.health().then(
      ({ aiProvider }) => setIsOffline(aiProvider === "offline"),
      () => {}, // The item list already reports an unreachable server.
    );
  }, []);

  return isOffline;
}
