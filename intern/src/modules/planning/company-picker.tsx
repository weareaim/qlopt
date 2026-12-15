import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useCompanies } from "@/modules/crm/hooks";

/** Klant zoeken op naam, plaats of sector; pijltjes en Enter. Leeg = zonder klant. */
export function CompanyPicker({
  value,
  onChange,
  id,
  autoFocus,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  id?: string;
  autoFocus?: boolean;
}) {
  const companies = useCompanies().data ?? [];
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const selected = companies.find((c) => c.id === value);
  const needle = q.trim().toLowerCase();
  const hits = companies
    .filter((c) => !needle || [c.name, c.city, c.sector].some((v) => v?.toLowerCase().includes(needle)))
    .slice(0, 8);
  const listId = `${id ?? "company"}-list`;

  if (selected)
    return (
      <div className="flex h-11 items-center justify-between rounded-[var(--radius-control)] border border-line-strong bg-surface px-3.5 text-[15px]">
        <span className="truncate font-semibold">{selected.name}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="-mr-2 flex size-9 items-center justify-center rounded-full text-muted hover:bg-primary-tint"
          aria-label="Andere klant kiezen"
        >
          <X className="size-4" />
        </button>
      </div>
    );

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoFocus={autoFocus}
        className="pl-9"
        placeholder="Zoek een klant, of laat leeg voor zonder klant"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, hits.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && hits[active]) {
            e.preventDefault();
            onChange(hits[active].id);
            setQ("");
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && hits.length ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface shadow-lg"
        >
          {hits.map((c, i) => (
            <li
              key={c.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(c.id);
                setQ("");
              }}
              onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer px-3.5 py-2.5 text-[14.5px]", i === active && "bg-primary-tint")}
            >
              <span className="font-semibold">{c.name}</span>
              <span className="text-muted">{c.city ? ` · ${c.city}` : ""}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
