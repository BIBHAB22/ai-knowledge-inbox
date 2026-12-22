import { AddItemForm } from "./components/AddItemForm.tsx";
import { AskPanel } from "./components/AskPanel.tsx";
import { ItemList } from "./components/ItemList.tsx";
import { useIsOffline } from "./hooks/useIsOffline.ts";
import { useItems } from "./hooks/useItems.ts";

export function App() {
  const { items, isLoading, loadError, reload, addItem } = useItems();
  const isOffline = useIsOffline();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 space-y-3">
        <h1 className="text-2xl font-semibold">AI Knowledge Inbox</h1>
        {isOffline && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Offline mode: search matches keywords and answers are quoted from your sources. Add a
            Gemini or OpenAI key to .env for semantic search and written answers.
          </p>
        )}
      </header>

      <main className="grid gap-10 md:grid-cols-[2fr_3fr]">
        <div className="min-w-0 space-y-8">
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Save something</h2>
            <AddItemForm onAdd={addItem} />
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Saved items</h2>
            <ItemList items={items} isLoading={isLoading} error={loadError} onRetry={reload} />
          </section>
        </div>
        <section className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold">Ask your inbox</h2>
          <AskPanel />
        </section>
      </main>
    </div>
  );
}
