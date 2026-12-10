import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusPill, type Tone } from "@/components/ui/status";
import { tr } from "@/lib/i18n";

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

/** Search box plus a row of filter chips. Chips scroll sideways on phones. */
export function ListToolbar({
  query,
  onQuery,
  filters,
  filter,
  onFilter,
  placeholder,
}: {
  query: string;
  onQuery: (q: string) => void;
  filters?: FilterOption[];
  filter?: string;
  onFilter?: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      {filters?.length ? (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => onFilter?.(f.value)}
              className={cn(
                "h-8 shrink-0 rounded-[var(--radius-control)] border px-3 text-[13.5px] transition-colors",
                filter === f.value
                  ? "border-primary bg-primary text-on-accent"
                  : "border-line-strong bg-surface text-foreground hover:border-faint",
              )}
            >
              {f.label}
              {f.count !== undefined ? (
                <span className={cn("num ml-1.5", filter === f.value ? "text-on-accent/70" : "text-muted")}>
                  {f.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <div />
      )}
      <label className="relative md:w-64">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={placeholder ?? tr("Search")}
          className="h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface pl-9 pr-4 text-[14px] placeholder:text-faint focus:border-primary focus:outline-none"
        />
      </label>
    </div>
  );
}

export function RecordList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {children}
    </ul>
  );
}

/** One row: reference, title and meta on the left, status on the right. Whole row is the link. */
export function RecordRow({
  to,
  params,
  reference,
  title,
  meta,
  status,
  trailing,
  tone,
}: {
  to: string;
  params?: Record<string, string>;
  reference?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  status?: { label: string; tone: Tone };
  trailing?: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <li>
      <Link
        to={to}
        params={params as never}
        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-background md:gap-4 md:px-5"
      >
        {tone ? <span className={cn("h-9 w-0.5 shrink-0 rounded-full", toneBar[tone])} aria-hidden /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {reference ? (
              <span className="num hidden shrink-0 text-[13px] text-muted sm:inline">{reference}</span>
            ) : null}
            <span className="line-clamp-2 text-[15px] font-medium leading-snug sm:truncate">{title}</span>
          </div>
          {meta || reference ? (
            <div className="mt-0.5 truncate text-[13.5px] text-muted">
              {reference ? (
                <span className="num sm:hidden">
                  {reference}
                  {meta ? ", " : ""}
                </span>
              ) : null}
              {meta}
            </div>
          ) : null}
        </div>
        {trailing ? (
          <div className="hidden shrink-0 text-[13.5px] text-muted sm:block">{trailing}</div>
        ) : null}
        {status ? <StatusPill tone={status.tone}>{status.label}</StatusPill> : null}
        <ChevronRight className="hidden size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 sm:block" />
      </Link>
    </li>
  );
}

const toneBar: Record<Tone, string> = {
  neutral: "bg-line-strong",
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
  primary: "bg-primary",
};

export function useFilteredRows<T>(rows: T[], query: string, text: (row: T) => string) {
  return React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => text(r).toLowerCase().includes(q));
  }, [rows, query, text]);
}
