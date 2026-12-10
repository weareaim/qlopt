import * as React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown at the top of a tab when the person may look but not change. */
export function ReadOnlyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-5 flex items-center gap-2 rounded-[var(--radius-control)] bg-foreground/[0.04] px-3 py-2.5 text-[13.5px] text-muted">
      <Lock className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function TabIntro({ children }: { children: React.ReactNode }) {
  return <p className="mb-5 max-w-[62ch] text-[14px] text-muted">{children}</p>;
}

/** A plain hairline list, rows are not links. */
export function RowList({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <ul
      className={cn(
        "divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface",
        className,
      )}
    >
      {children}
    </ul>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-[var(--radius-control)] border border-line-strong bg-background p-0.5"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-9 min-w-16 rounded-[8px] px-3 text-[13.5px] transition-colors disabled:cursor-not-allowed",
              active
                ? "bg-surface font-medium text-foreground shadow-[0_0_0_1px_var(--hairline-strong)]"
                : "text-muted hover:text-foreground",
              disabled && !active && "opacity-60",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
