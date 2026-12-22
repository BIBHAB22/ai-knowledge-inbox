import { Inbox } from "lucide-react";
import type { Item } from "../api/client.ts";
import { timeAgo } from "../lib/format.ts";
import { EmptyState, ErrorMessage, SourceIcon, SourceLink } from "./ui.tsx";

interface ItemListProps {
  items: Item[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  /** An item to point out, such as the one just saved. */
  highlightId: string | null;
}

export function ItemList({ items, isLoading, error, onRetry, highlightId }: ItemListProps) {
  if (error) {
    return (
      <ErrorMessage>
        {error}{" "}
        <button type="button" onClick={onRetry} className="font-medium underline">
          Retry
        </button>
      </ErrorMessage>
    );
  }
  if (isLoading) return <LoadingRows />;
  if (items.length === 0) {
    return (
      <EmptyState icon={<Inbox className="size-6" />} title="Your inbox is empty">
        Save a note or a web page, and it will appear here.
      </EmptyState>
    );
  }
  return (
    <ul className="-mx-2 space-y-1">
      {items.map((item) => (
        <ItemRow key={item.id} item={item} isHighlighted={item.id === highlightId} />
      ))}
    </ul>
  );
}

function ItemRow({ item, isHighlighted }: { item: Item; isHighlighted: boolean }) {
  // A short note's title is the whole note, so a preview would only repeat it.
  const showPreview = item.preview !== item.title;
  return (
    <li
      className={`flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-slate-50 ${
        isHighlighted ? "animate-just-added" : ""
      }`}
    >
      <SourceIcon sourceType={item.sourceType} />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium leading-snug wrap-anywhere text-slate-900">{item.title}</p>
        {showPreview && <p className="line-clamp-2 text-sm text-slate-500">{item.preview}</p>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-xs text-slate-400">
          {item.url && (
            <>
              <SourceLink url={item.url} />
              <span aria-hidden>·</span>
            </>
          )}
          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()}>
            {timeAgo(item.createdAt)}
          </time>
          <span aria-hidden>·</span>
          <span title="Pieces of text searched separately">
            {item.chunkCount} {item.chunkCount === 1 ? "chunk" : "chunks"}
          </span>
        </div>
      </div>
    </li>
  );
}

function LoadingRows() {
  return (
    <div aria-label="Loading saved items" className="space-y-4 py-1">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex animate-pulse gap-3">
          <div className="size-9 rounded-lg bg-slate-100" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-2/3 rounded bg-slate-100" />
            <div className="h-3 w-full rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
