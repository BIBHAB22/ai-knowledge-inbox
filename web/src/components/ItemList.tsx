import type { Item } from "../api/client.ts";
import { ErrorMessage, SourceLink } from "./ui.tsx";

interface ItemListProps {
  items: Item[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ItemList({ items, isLoading, error, onRetry }: ItemListProps) {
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
  if (isLoading) return <p className="text-sm text-stone-500">Loading…</p>;
  if (items.length === 0) {
    return <p className="text-sm text-stone-500">Nothing saved yet. Add a note or URL above.</p>;
  }
  return (
    <ul className="divide-y divide-stone-200">
      {items.map((item) => (
        <ItemRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

function ItemRow({ item }: { item: Item }) {
  // A short note's title is the whole note, so a preview would only repeat it.
  const showPreview = item.preview !== item.title;
  return (
    <li className="space-y-1 py-3">
      <p className="text-sm font-medium wrap-anywhere">{item.title}</p>
      {item.url && <SourceLink url={item.url} />}
      {showPreview && <p className="line-clamp-2 text-sm text-stone-600">{item.preview}</p>}
      <p className="text-xs text-stone-500">
        {item.sourceType === "url" ? "URL" : "Note"} ·{" "}
        <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time> ·{" "}
        {item.chunkCount} {item.chunkCount === 1 ? "chunk" : "chunks"}
      </p>
    </li>
  );
}
