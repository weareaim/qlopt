import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Search, X } from "lucide-react";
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
  const searchRef = React.useRef<HTMLInputElement>(null);
  // "/" jumps to the search box from anywhere on the page (unless you are typing somewhere).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      {filters?.length ? (
        <div
          role="group"
          aria-label={tr("Filter")}
          className="scroll-fade-x -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
        >
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => onFilter?.(f.value)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors",
                filter === f.value
                  ? "border-primary bg-primary text-on-accent"
                  : "border-line-strong bg-surface text-foreground hover:border-primary/40 hover:bg-primary-tint/50",
              )}
            >
              {f.label}
              {f.count !== undefined ? (
                <span className={cn("num ml-1.5", filter === f.value ? "text-on-accent/80" : "text-muted")}>
                  {f.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <div />
      )}
      <div role="search" className="relative shrink-0 md:w-64">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
        />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              onQuery("");
            }
          }}
          aria-label={placeholder ?? tr("Search")}
          placeholder={placeholder ?? tr("Search")}
          className="h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface pl-9 pr-10 text-[14px] placeholder:text-faint transition-[border-color,box-shadow] hover:border-faint focus:border-primary focus:shadow-[var(--ring)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              onQuery("");
              searchRef.current?.focus();
            }}
            aria-label={tr("Clear search")}
            className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-[8px] text-muted hover:bg-primary-tint/60 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : (
          <kbd
            aria-hidden
            className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[5px] border border-line px-1.5 text-[11.5px] text-faint md:block"
          >
            /
          </kbd>
        )}
      </div>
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
        className="group relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-primary-tint/40 focus-visible:bg-primary-tint/40 focus-visible:outline-offset-[-2px] md:gap-4 md:px-5"
      >
        {tone ? (
          <span
            className={cn("absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full", toneBar[tone])}
            aria-hidden
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {reference ? (
              <span className="num hidden shrink-0 text-[13px] text-muted sm:inline">{reference}</span>
            ) : null}
            <span className="line-clamp-2 text-[15px] font-semibold leading-snug group-hover:text-primary sm:truncate">
              {title}
            </span>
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
        <ChevronRight
          aria-hidden
          className="hidden size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:block"
        />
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
