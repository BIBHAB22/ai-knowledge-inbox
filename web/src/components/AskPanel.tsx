import { useState, type FormEvent } from "react";
import { useAsk } from "../hooks/useAsk.ts";
import { AnswerView } from "./AnswerView.tsx";
import { Button, ErrorMessage, inputStyles } from "./ui.tsx";

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const { state, ask } = useAsk();
  const isLoading = state.status === "loading";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(question.trim());
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="Question"
          className={inputStyles}
          placeholder="What do you want to know?"
          maxLength={1000}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button type="submit" disabled={isLoading || !question.trim()}>
          Ask
        </Button>
      </form>

      <div aria-live="polite" className="space-y-4">
        {state.status === "idle" && (
          <p className="text-sm text-stone-500">
            Answers use only what you have saved, and show the passages they came from.
          </p>
        )}
        {state.status !== "idle" && <h3 className="font-medium wrap-anywhere">{state.question}</h3>}
        {isLoading && <p className="text-sm text-stone-500">Searching your inbox…</p>}
        {state.status === "error" && <ErrorMessage>{state.message}</ErrorMessage>}
        {state.status === "done" && <AnswerView response={state.response} />}
      </div>
    </div>
  );
}
