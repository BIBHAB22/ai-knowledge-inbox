import { CheckCircle2, FileText, Globe, Link2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { errorMessage, type IngestRequest, type Item } from "../api/client.ts";
import { Button, ErrorMessage, Spinner, inputStyles } from "./ui.tsx";

type SourceType = IngestRequest["sourceType"];

const MAX_NOTE_LENGTH = 100_000;
const SAVED_MESSAGE_MS = 4000;

const MODES = [
  { value: "note", label: "Note", Icon: FileText },
  { value: "url", label: "Web page", Icon: Globe },
] as const;

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

export function AddItemForm({ onAdd }: { onAdd: (request: IngestRequest) => Promise<Item> }) {
  const [sourceType, setSourceType] = useState<SourceType>("note");
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);

  const isNote = sourceType === "note";
  const isEmpty = !(isNote ? note : url).trim();

  useEffect(() => {
    if (!savedTitle) return;
    const timer = setTimeout(() => setSavedTitle(null), SAVED_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [savedTitle]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isEmpty || isSaving) return;
    setIsSaving(true);
    setError(null);
    setSavedTitle(null);
    try {
      const item = await onAdd(isNote ? { sourceType, content: note } : { sourceType, url: url.trim() });
      setSavedTitle(item.title);
      if (isNote) setNote("");
      else setUrl("");
    } catch (cause) {
      setError(errorMessage(cause)); // Input is kept so the user can fix it and retry.
    } finally {
      setIsSaving(false);
    }
  }

  /** Cmd/Ctrl+Enter saves a note, as in most editors. */
  function handleNoteKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset disabled={isSaving} className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        <legend className="sr-only">What to save</legend>
        {MODES.map(({ value, label, Icon }) => (
          <label
            key={value}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium text-slate-600 transition hover:text-slate-900 has-checked:bg-white has-checked:text-indigo-700 has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-indigo-400"
          >
            <input
              type="radio"
              name="sourceType"
              className="sr-only"
              checked={sourceType === value}
              onChange={() => {
                setSourceType(value);
                setError(null);
              }}
            />
            <Icon aria-hidden className="size-4" />
            {label}
          </label>
        ))}
      </fieldset>

      {isNote ? (
        <div>
          <textarea
            aria-label="Note"
            className={`${inputStyles} min-h-32 resize-y leading-relaxed`}
            rows={5}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Write or paste anything you want to remember…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={handleNoteKeyDown}
            disabled={isSaving}
          />
          <div className="mt-1.5 flex justify-between text-xs text-slate-400">
            {/* Phones have no keyboard shortcut, so the hint is for wider screens. */}
            <span className="hidden sm:inline">
              <kbd className="font-sans">{isMac ? "⌘" : "Ctrl"} Enter</kbd> to save
            </span>
            {note.length > 0 && <span className="ml-auto">{note.length.toLocaleString()} characters</span>}
          </div>
        </div>
      ) : (
        <div>
          <div className="relative">
            <Link2
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              aria-label="URL"
              className={`${inputStyles} pl-10`}
              type="url"
              placeholder="https://example.com/article"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              disabled={isSaving}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            The page's text is fetched and saved. Pages that need JavaScript or a login can't be read.
          </p>
        </div>
      )}

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSaving || isEmpty}>
          {isSaving && <Spinner />}
          {isSaving ? (isNote ? "Saving…" : "Fetching page…") : isNote ? "Save note" : "Save page"}
        </Button>
        {savedTitle && (
          <p role="status" className="flex min-w-0 items-center gap-1.5 text-sm text-emerald-700">
            <CheckCircle2 aria-hidden className="size-4 shrink-0" />
            <span className="truncate">Saved “{savedTitle}”</span>
          </p>
        )}
      </div>
    </form>
  );
}
