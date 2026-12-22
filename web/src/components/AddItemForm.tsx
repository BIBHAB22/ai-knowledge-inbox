import { useState, type FormEvent } from "react";
import { errorMessage, type IngestRequest } from "../api/client.ts";
import { Button, ErrorMessage, inputStyles } from "./ui.tsx";

type SourceType = IngestRequest["sourceType"];

const MODES: { value: SourceType; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "url", label: "URL" },
];

export function AddItemForm({ onAdd }: { onAdd: (request: IngestRequest) => Promise<void> }) {
  const [sourceType, setSourceType] = useState<SourceType>("note");
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNote = sourceType === "note";
  const isEmpty = !(isNote ? note : url).trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      await onAdd(isNote ? { sourceType, content: note } : { sourceType, url: url.trim() });
      if (isNote) setNote("");
      else setUrl("");
    } catch (cause) {
      setError(errorMessage(cause)); // Input is kept so the user can fix it and retry.
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <fieldset disabled={isSaving} className="flex gap-4 text-sm">
        <legend className="sr-only">What to save</legend>
        {MODES.map(({ value, label }) => (
          <label key={value} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="sourceType"
              className="accent-teal-700"
              checked={sourceType === value}
              onChange={() => {
                setSourceType(value);
                setError(null);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {isNote ? (
        <textarea
          aria-label="Note"
          className={inputStyles}
          rows={4}
          maxLength={100_000}
          placeholder="Write or paste a note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          disabled={isSaving}
        />
      ) : (
        <input
          aria-label="URL"
          className={inputStyles}
          type="url"
          placeholder="https://example.com/article"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          disabled={isSaving}
        />
      )}

      {error && <ErrorMessage>{error}</ErrorMessage>}
      <Button type="submit" disabled={isSaving || isEmpty}>
        {isSaving ? (isNote ? "Saving…" : "Fetching page…") : isNote ? "Save note" : "Save URL"}
      </Button>
    </form>
  );
}
