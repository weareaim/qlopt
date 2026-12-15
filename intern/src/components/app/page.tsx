import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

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
          className="no-print -ml-2 mb-2 inline-flex min-h-10 items-center gap-0.5 rounded-[8px] px-1.5 text-[14px] font-medium text-muted hover:text-primary"
        >
          <ChevronLeft className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {eyebrow ? <div className="mb-1.5 text-[13.5px] font-medium text-muted">{eyebrow}</div> : null}
          <h1 className="font-display text-[26px] text-foreground md:text-[32px]">{title}</h1>
          {description ? <p className="mt-2 max-w-[62ch] text-[15px] text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="no-print flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Section({
  title,
  description,
  aside,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mt-8 first:mt-0", className)}>
      {title || aside || description ? (
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <div>
            {title ? <h2 className="font-heading text-[16.5px] text-foreground">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-[13.5px] text-muted">{description}</p> : null}
          </div>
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
  icon: Icon = Inbox,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center">
      <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-primary-tint text-primary">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="text-[15px] font-semibold">{title}</p>
      {text ? <p className="mx-auto mt-1 max-w-[46ch] text-[14px] text-muted">{text}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

function SkeletonRows() {
  return (
    <div aria-hidden className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-0">
          <div className="flex-1">
            <div className="skeleton h-4 w-[55%]" />
            <div className="skeleton mt-2 h-3 w-[35%]" />
          </div>
          <div className="skeleton h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Skeleton rows while a list loads. Keeps the layout from jumping. */
export function Loading() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Laden…
      </span>
      <SkeletonRows />
    </div>
  );
}

/** Skeleton of a whole page (title plus rows), for detail pages that are still loading. */
export function PageLoading() {
  return (
    <Page>
      <div aria-busy="true">
        <span className="sr-only" role="status">
          Laden…
        </span>
        <div aria-hidden className="mb-9">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton mt-4 h-8 w-80 max-w-[80%]" />
        </div>
        <SkeletonRows />
      </div>
    </Page>
  );
}

export function NotFound({ what, back }: { what: string; back: { to: string; label: string } }) {
  return (
    <Page>
      <PageHeader
        title={`${what} niet gevonden`}
        back={back}
        description={"Mogelijk verwijderd, of de link is niet compleet."}
      />
    </Page>
  );
}
