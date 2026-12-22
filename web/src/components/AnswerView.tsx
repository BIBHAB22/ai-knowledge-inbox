import type { QueryResponse, Source } from "../api/client.ts";
import { SourceLink } from "./ui.tsx";

export function AnswerView({ response: { answer, sources } }: { response: QueryResponse }) {
  if (answer === null) {
    return (
      <p className="text-sm text-stone-600">
        Nothing you have saved looks relevant to this question. Try rewording it, or save something
        on the topic.
      </p>
    );
  }

  const cited = sources.filter((source) => source.cited);
  const uncited = sources.filter((source) => !source.cited);
  return (
    <>
      <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">
        <AnswerText answer={answer} />
      </p>
      {cited.length > 0 && <SourceList heading="Sources" sources={cited} />}
      {uncited.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-stone-600">
            Also retrieved, not cited ({uncited.length})
          </summary>
          <SourceList sources={uncited} />
        </details>
      )}
    </>
  );
}

/** Turns each [n] into a link to its source. The rest stays plain text, never HTML. */
function AnswerText({ answer }: { answer: string }) {
  return answer.split(/(\[\d+\])/).map((part, index) => {
    const citation = /^\[(\d+)\]$/.exec(part)?.[1];
    if (!citation) return part;
    return (
      <a
        key={index}
        href={`#source-${citation}`}
        aria-label={`Source ${citation}`}
        className="font-medium text-teal-700 hover:underline"
      >
        {part}
      </a>
    );
  });
}

function SourceList({ heading, sources }: { heading?: string; sources: Source[] }) {
  return (
    <section className="space-y-2 pt-2">
      {heading && <h4 className="text-sm font-medium text-stone-600">{heading}</h4>}
      <ol className="space-y-2">
        {sources.map((source) => (
          <li
            key={source.citation}
            id={`source-${source.citation}`}
            className="space-y-1 rounded-md border border-stone-200 bg-white p-3 target:border-teal-700"
          >
            <div className="flex justify-between gap-3 text-sm">
              <span className="font-medium wrap-anywhere">
                [{source.citation}] {source.title}
              </span>
              <span className="shrink-0 text-stone-500" title="Cosine similarity to the question">
                {source.score.toFixed(2)}
              </span>
            </div>
            {source.url && <SourceLink url={source.url} />}
            <p className="max-h-40 overflow-y-auto text-sm whitespace-pre-wrap text-stone-600 wrap-anywhere">
              {source.snippet}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
