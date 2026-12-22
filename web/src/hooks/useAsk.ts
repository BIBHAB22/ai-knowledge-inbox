import { useCallback, useState } from "react";
import { api, errorMessage, type QueryResponse } from "../api/client.ts";

/** One state at a time, so the UI cannot show an answer and an error together. */
export type AskState =
  | { status: "idle" }
  | { status: "loading"; question: string }
  | { status: "error"; question: string; message: string }
  | { status: "done"; question: string; response: QueryResponse };

export function useAsk() {
  const [state, setState] = useState<AskState>({ status: "idle" });

  const ask = useCallback(async (question: string) => {
    setState({ status: "loading", question });
    try {
      setState({ status: "done", question, response: await api.query({ question }) });
    } catch (error) {
      setState({ status: "error", question, message: errorMessage(error) });
    }
  }, []);

  return { state, ask };
}
