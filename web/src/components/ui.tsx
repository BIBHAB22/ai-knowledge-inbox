import { AlertCircle, ExternalLink, FileText, Globe, LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Item } from "../api/client.ts";
import { hostname } from "../lib/format.ts";

export const inputStyles =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm shadow-xs transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500";

export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 active:bg-indigo-700 disabled:bg-indigo-300 disabled:shadow-none ${className}`}
      {...props}
    />
  );
}

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <LoaderCircle aria-hidden className={`animate-spin ${className}`} />;
}

interface PanelProps {
  title: string;
  icon: ReactNode;
  /** Shown beside the title, e.g. a count. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ title, icon, aside, children, className = "" }: PanelProps) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      <header className="mb-4 flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
          {icon}
        </span>
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
    >
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

/** Empty or idle states: an icon with a short explanation. */
export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        {icon}
      </span>
      <p className="font-medium text-slate-700">{title}</p>
      {children && <p className="mt-1 max-w-xs text-sm text-slate-500">{children}</p>}
    </div>
  );
}

const SOURCE_STYLES = {
  note: { Icon: FileText, label: "Note", tile: "bg-amber-50 text-amber-600" },
  url: { Icon: Globe, label: "Web page", tile: "bg-sky-50 text-sky-600" },
} as const;

/** A coloured tile that tells notes and web pages apart at a glance. */
export function SourceIcon({ sourceType, small = false }: { sourceType: Item["sourceType"]; small?: boolean }) {
  const { Icon, label, tile } = SOURCE_STYLES[sourceType];
  return (
    <span
      title={label}
      className={`grid shrink-0 place-items-center rounded-lg ${tile} ${small ? "size-6" : "size-9"}`}
    >
      <Icon aria-label={label} className={small ? "size-3.5" : "size-4.5"} />
    </span>
  );
}

/** Saved URLs come from user input; the API only accepts http(s), so they are safe as links. */
export function SourceLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={url}
      className="inline-flex max-w-full items-center gap-1 text-xs text-slate-500 hover:text-indigo-600"
    >
      <span className="truncate">{hostname(url)}</span>
      <ExternalLink aria-hidden className="size-3 shrink-0" />
    </a>
  );
}
