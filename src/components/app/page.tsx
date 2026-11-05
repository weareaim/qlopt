import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <main
      className={cn("print-page mx-auto w-full max-w-[1120px] px-4 pb-16 pt-5 md:px-10 md:pt-10", className)}
    >
      {children}
    </main>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  back,
  eyebrow,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { to: string; label: string };
  eyebrow?: React.ReactNode;
}) {
  return (
    <header className="mb-6 md:mb-9">
      {back ? (
        <Link
          to={back.to}
          className="no-print -ml-1 mb-3 inline-flex items-center gap-0.5 text-[14px] text-muted hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <div className="mb-2 text-[12px] font-medium uppercase tracking-[0.08em] text-muted">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="font-display text-[28px] text-foreground md:text-[34px]">{title}</h1>
          {description ? <p className="mt-2 max-w-[62ch] text-[15px] text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="no-print flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Section({
  title,
  aside,
  children,
  className,
}: {
  title?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mt-8 first:mt-0", className)}>
      {title ? (
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
          {aside ? <div className="text-[13.5px] text-muted">{aside}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A white panel with hairline border, used sparingly for grouped content. */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-[var(--radius-panel)] border border-line bg-surface", className)}>
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="text-[15px] font-medium">{title}</p>
      {text ? <p className="mx-auto mt-1 max-w-[46ch] text-[14px] text-muted">{text}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Loading() {
  return <div className="py-16 text-center text-[14px] text-muted">{tr("Loading…")}</div>;
}

export function NotFound({ what, back }: { what: string; back: { to: string; label: string } }) {
  return (
    <Page>
      <PageHeader
        title={tr("{what} not found", { what })}
        back={back}
        description={tr("It may have been deleted, or the link is incomplete.")}
      />
    </Page>
  );
}
