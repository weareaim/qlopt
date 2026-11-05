import { cn } from "@/lib/utils";
import { APP_NAME } from "@/app/brand";

/** Product mark: a square tile with a check, next to the name. */
export function Wordmark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden
        className={cn(
          "flex size-7 items-center justify-center rounded-[7px]",
          inverted ? "bg-white text-foreground" : "bg-foreground text-white",
        )}
      >
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2}>
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-[18px] font-semibold tracking-[-0.03em]">{APP_NAME}</span>
    </span>
  );
}
