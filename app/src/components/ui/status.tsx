import { cn } from "@/lib/utils";

export type Tone = "neutral" | "good" | "warn" | "bad" | "primary";

const dot: Record<Tone, string> = {
  neutral: "bg-faint",
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
  primary: "bg-primary",
};
const pill: Record<Tone, string> = {
  neutral: "bg-foreground/[0.06] text-muted",
  good: "bg-good-tint text-good",
  warn: "bg-warn-tint text-warn",
  bad: "bg-bad-tint text-bad",
  primary: "bg-primary-tint text-primary",
};

export function StatusDot({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", dot[tone], className)} />
  );
}

export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium whitespace-nowrap",
        pill[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
