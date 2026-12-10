import { useSession } from "@/app/session";
import { LOCALES, tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Two-option switch, English and Nederlands. Saved on the person when signed in. */
export function LanguageSwitch({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  const { locale, changeLocale } = useSession();
  return (
    <div
      role="radiogroup"
      aria-label={tr("Language")}
      className={cn(
        "inline-flex h-9 rounded-[var(--radius-control)] border p-0.5",
        inverted ? "border-white/15 bg-white/5" : "border-line-strong bg-surface",
        className,
      )}
    >
      {LOCALES.map((l) => {
        const on = locale === l.value;
        return (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => void changeLocale(l.value)}
            className={cn(
              "rounded-[6px] px-3 text-[13px] transition-colors",
              inverted
                ? on
                  ? "bg-white font-medium text-brand"
                  : "text-white/70 hover:text-white"
                : on
                  ? "bg-foreground font-medium text-background"
                  : "text-muted hover:text-foreground",
            )}
          >
            {l.label}
          </button>
        );
      })}
    </div>
  );
}
