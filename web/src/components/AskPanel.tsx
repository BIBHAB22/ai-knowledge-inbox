import { ArrowUp, MessageSquareText, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAsk } from "../hooks/useAsk.ts";
import { AnswerView } from "./AnswerView.tsx";
import { Button, EmptyState, ErrorMessage, Spinner, inputStyles } from "./ui.tsx";

export function AskPanel({ hasItems }: { hasItems: boolean }) {
  const [question, setQuestion] = useState("");
  const { state, ask } = useAsk();
  const isLoading = state.status === "loading";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (question.trim() && !isLoading) void ask(question.trim());
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
          />
          <input
            aria-label="Question"
            className={`${inputStyles} pl-10`}
            placeholder={hasItems ? "Ask about what you've saved…" : "Save something first"}
            maxLength={1000}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={isLoading || !question.trim()} aria-label="Ask">
          {isLoading ? <Spinner /> : <ArrowUp aria-hidden className="size-4" />}
          <span className="hidden sm:inline">Ask</span>
        </Button>
      </form>

      <div aria-live="polite">
        {state.status === "idle" ? (
          <EmptyState icon={<MessageSquareText className="size-6" />} title="Ask anything about your inbox">
            Answers use only what you have saved, and every claim links to the passage it came from.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            <p className="text-lg font-semibold leading-snug wrap-anywhere text-slate-900">
              {state.question}
            </p>
            {state.status === "loading" && <LoadingAnswer />}
            {state.status === "error" && (
              <ErrorMessage>
                {state.message}{" "}
                <button type="button" onClick={() => void ask(state.question)} className="font-medium underline">
                  Try again
                </button>
              </ErrorMessage>
            )}
            {state.status === "done" && <AnswerView response={state.response} />}
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingAnswer() {
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner className="size-4 text-indigo-500" />
        Searching your inbox and writing an answer…
      </p>
      <div className="animate-pulse space-y-2.5">
        <div className="h-3 w-full rounded bg-slate-100" />
        <div className="h-3 w-11/12 rounded bg-slate-100" />
        <div className="h-3 w-3/5 rounded bg-slate-100" />
      </div>
    </div>
  );
}
