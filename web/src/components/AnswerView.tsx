import { Check, ChevronDown, Copy, SearchX } from "lucide-react";
import { useState } from "react";
import type { QueryResponse, Source } from "../api/client.ts";
import { EmptyState, SourceIcon, SourceLink } from "./ui.tsx";

export function AnswerView({ response: { answer, sources } }: { response: QueryResponse }) {
  // Hovering a citation in the answer highlights its source, and the other way round.
  const [activeCitation, setActiveCitation] = useState<number | null>(null);

  if (answer === null) {
    return (
      <EmptyState icon={<SearchX className="size-6" />} title="Nothing relevant saved">
        Nothing in your inbox matches this question. Try rewording it, or save something on the topic.
      </EmptyState>
    );
  }

  const cited = sources.filter((source) => source.cited);
  const uncited = sources.filter((source) => !source.cited);
  const sourceListProps = { activeCitation, onActivate: setActiveCitation };

  return (
    <div className="space-y-6">
      <div className="relative rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 pr-12">
        <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere text-slate-800">
          <AnswerText answer={answer} {...sourceListProps} />
        </p>
        <CopyButton text={answer} />
      </div>

      {cited.length > 0 && <SourceList heading="Sources" sources={cited} {...sourceListProps} />}
      {uncited.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700">
            <ChevronDown aria-hidden className="size-4 transition group-open:rotate-180" />
            Also retrieved, not cited ({uncited.length})
          </summary>
          <SourceList sources={uncited} {...sourceListProps} className="mt-3" />
        </details>
      )}
    </div>
  );
}

interface CitationProps {
  activeCitation: number | null;
  onActivate: (citation: number | null) => void;
}

/** Turns each [n] into a link to its source. The rest stays plain text, never HTML. */
function AnswerText({ answer, activeCitation, onActivate }: { answer: string } & CitationProps) {
  return answer.split(/(\[\d+\])/).map((part, index) => {
    const digits = /^\[(\d+)\]$/.exec(part)?.[1];
    if (!digits) return part;
    const citation = Number(digits);
    return (
      <a
        key={index}
        href={`#source-${citation}`}
        aria-label={`Source ${citation}`}
        onMouseEnter={() => onActivate(citation)}
        onMouseLeave={() => onActivate(null)}
        onFocus={() => onActivate(citation)}
        onBlur={() => onActivate(null)}
        className={`mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-md px-1 align-text-top text-xs font-semibold no-underline transition ${
          activeCitation === citation
            ? "bg-indigo-600 text-white"
            : "bg-indigo-100 text-indigo-700 hover:bg-indigo-200"
        }`}
      >
        {citation}
      </a>
    );
  });
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? "Copied" : "Copy answer"}
      title={copied ? "Copied" : "Copy answer"}
      className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-slate-700"
    >
      {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
    </button>
  );
}

function SourceList({
  heading,
  sources,
  className = "",
  ...citationProps
}: { heading?: string; sources: Source[]; className?: string } & CitationProps) {
  return (
    <section className={`space-y-2.5 ${className}`}>
      {heading && (
        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{heading}</h3>
      )}
      <ol className="space-y-2.5">
        {sources.map((source) => (
          <SourceCard key={source.citation} source={source} {...citationProps} />
        ))}
      </ol>
    </section>
  );
}

function SourceCard({ source, activeCitation, onActivate }: { source: Source } & CitationProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isActive = activeCitation === source.citation;
  const isLong = source.snippet.length > 280;

  return (
    <li
      id={`source-${source.citation}`}
      onMouseEnter={() => onActivate(source.citation)}
      onMouseLeave={() => onActivate(null)}
      className={`scroll-mt-6 rounded-xl border bg-white p-3.5 transition target:border-indigo-400 target:ring-4 target:ring-indigo-100 ${
        isActive ? "border-indigo-300 shadow-sm" : "border-slate-200"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold transition ${
            isActive ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
          }`}
        >
          {source.citation}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <SourceIcon sourceType={source.sourceType} small />
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900" title={source.title}>
              {source.title}
            </p>
            <Relevance score={source.score} />
          </div>
          {source.url && (
            <div className="mt-0.5">
              <SourceLink url={source.url} />
            </div>
          )}
          <p
            className={`mt-2 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere text-slate-600 ${
              isExpanded ? "" : "line-clamp-4"
            }`}
          >
            {source.snippet}
          </p>
          {isLong && (
            <button
              type="button"
              onClick={() => setIsExpanded((value) => !value)}
              className="mt-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              {isExpanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Cosine similarity as a small meter. Useful scores sit between about 0.2 and 0.8. */
function Relevance({ score }: { score: number }) {
  const fill = Math.min(100, Math.max(0, score * 100));
  return (
    <span
      className="flex shrink-0 items-center gap-1.5 text-xs text-slate-400 tabular-nums"
      title="Similarity to your question (cosine similarity)"
    >
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-100">
        <span className="block h-full rounded-full bg-indigo-400" style={{ width: `${fill}%` }} />
      </span>
      {score.toFixed(2)}
    </span>
  );
}
