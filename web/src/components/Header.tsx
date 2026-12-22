import { Inbox } from "lucide-react";
import type { Provider } from "../hooks/useProvider.ts";

const PROVIDER_LABELS: Record<Provider, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  offline: "Offline mode",
};

export function Header({ provider }: { provider: Provider | null }) {
  return (
    <header className="mb-8 space-y-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200">
          <Inbox aria-hidden className="size-5.5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">AI Knowledge Inbox</h1>
          <p className="text-sm text-slate-500">
            Save notes and web pages, then ask questions answered from them.
          </p>
        </div>
        {provider && <ProviderBadge provider={provider} />}
      </div>

      {provider === "offline" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong className="font-medium">Offline mode.</strong> Search matches keywords and answers
          are quoted from your sources. Add a Gemini or OpenAI key to <code>.env</code> for semantic
          search and written answers.
        </p>
      )}
    </header>
  );
}

function ProviderBadge({ provider }: { provider: Provider }) {
  const isOffline = provider === "offline";
  return (
    <span
      title={isOffline ? "No AI key set" : `Answers are written by ${PROVIDER_LABELS[provider]}`}
      className={`ml-auto hidden shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex ${
        isOffline
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      <span className={`size-1.5 rounded-full ${isOffline ? "bg-amber-500" : "bg-emerald-500"}`} />
      {PROVIDER_LABELS[provider]}
    </span>
  );
}
