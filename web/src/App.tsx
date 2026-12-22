import { Library, MessageSquareText, Plus } from "lucide-react";
import { AddItemForm } from "./components/AddItemForm.tsx";
import { AskPanel } from "./components/AskPanel.tsx";
import { Header } from "./components/Header.tsx";
import { ItemList } from "./components/ItemList.tsx";
import { Panel } from "./components/ui.tsx";
import { useItems } from "./hooks/useItems.ts";
import { useProvider } from "./hooks/useProvider.ts";

export function App() {
  const { items, isLoading, loadError, reload, addItem, lastAddedId } = useItems();
  const provider = useProvider();

  return (
    <div className="min-h-screen bg-linear-to-b from-indigo-50/70 to-slate-50 to-40%">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <Header provider={provider} />

        <main className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Panel title="Add to your inbox" icon={<Plus className="size-4.5" />}>
            <AddItemForm onAdd={addItem} />
          </Panel>

          {/* Beside the other panels on wide screens, between them on narrow ones. */}
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Panel title="Ask your inbox" icon={<MessageSquareText className="size-4.5" />}>
              <AskPanel hasItems={items.length > 0} />
            </Panel>
          </div>

          <Panel
            title="Saved"
            icon={<Library className="size-4.5" />}
            aside={
              items.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {items.length}
                </span>
              )
            }
          >
            <ItemList
              items={items}
              isLoading={isLoading}
              error={loadError}
              onRetry={reload}
              highlightId={lastAddedId}
            />
          </Panel>
        </main>
      </div>
    </div>
  );
}
