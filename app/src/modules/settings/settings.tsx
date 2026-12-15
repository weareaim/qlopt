// Settings: an overview of general settings and modules, a page per module, and a setup wizard per module
// that explains each setting. The modules and their steps are data in setup.ts.
import * as React from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Circle, Info, Lightbulb, Lock } from "lucide-react";
import { useReadySession } from "@/app/session";
import { EmptyState, Page, PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { tr, trn } from "@/lib/i18n";
import {
  OLD_TABS,
  SETUP,
  isModuleOn,
  moduleByKey,
  moduleProgress,
  nextStep,
  stepStatus,
  type ModuleDef,
  type SetupFacts,
  type StepDef,
  type StepStatus,
} from "./setup";
import { ICONS, StepBody, useSetupFacts } from "./modules";
import { ModuleSwitch } from "./organisation";
import { Segmented } from "./parts";

type View = "wizard" | "all";
interface Search {
  module?: string;
  view?: View;
  step?: string;
}

/** The route has no search schema: read the raw search, and write it with navigate. */
function useSettingsSearch(): [Search, (next: Search, replace?: boolean) => void] {
  const raw = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  const navigate = useNavigate();
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  let search: Search = {
    module: str(raw?.module),
    view: raw?.view === "wizard" || raw?.view === "all" ? raw.view : undefined,
    step: str(raw?.step),
  };
  // Links from before the module layout used ?tab=.
  const old = str(raw?.tab);
  if (old && !search.module && old in OLD_TABS)
    search = { module: OLD_TABS[old].module, step: OLD_TABS[old].step };
  const go = React.useCallback(
    (next: Search, replace?: boolean) => {
      const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v));
      void navigate({ to: "/settings", search: clean as never, replace });
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    },
    [navigate],
  );
  return [search, go];
}

export function SettingsPage() {
  const [search, go] = useSettingsSearch();
  const facts = useSetupFacts();
  const m = search.module ? moduleByKey(search.module) : undefined;
  if (m) return <ModulePage module={m} search={search} go={go} facts={facts} />;
  return <Overview go={go} facts={facts} />;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

function Overview({ go, facts }: { go: (s: Search) => void; facts: SetupFacts | null }) {
  const { organization } = useReadySession();
  const modules = organization.modules;
  const on = SETUP.filter((m) => isModuleOn(m, modules));
  const totals = on.reduce(
    (acc, m) => {
      const p = moduleProgress(m, facts);
      return { done: acc.done + p.done, total: acc.total + p.total };
    },
    { done: 0, total: 0 },
  );
  const next = nextStep(facts, modules);
  const general = SETUP.filter((m) => m.group === "general");
  const rest = SETUP.filter((m) => m.group === "module");

  return (
    <Page>
      <PageHeader
        title={tr("Settings")}
        description={tr(
          "Set Qlopt up per module. Each module has a wizard that explains what a setting does and what you can choose.",
        )}
      />

      {facts ? (
        <section
          className={cn(
            "mb-8 rounded-[var(--radius-panel)] border px-4 py-4 md:px-6 md:py-5",
            next ? "border-primary/25 bg-primary-tint/60" : "border-good/25 bg-good-tint/60",
          )}
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-muted">
                {tr("{done} of {total} steps set up", { done: totals.done, total: totals.total })}
              </p>
              <h2 className="mt-1 font-heading text-[18px]">
                {next
                  ? tr("Next: {module}, {step}", { module: next.module.title(), step: next.step.title() })
                  : tr("Every module that is on has been set up")}
              </h2>
              <p className="mt-1 max-w-[62ch] text-[14px] text-muted">
                {next
                  ? next.step.what()
                  : tr("You can change any setting later. Switching a module on adds its steps here.")}
              </p>
              <Progress
                value={totals.total ? totals.done / totals.total : 1}
                className="mt-3 max-w-[420px]"
              />
            </div>
            {next ? (
              <Button
                className="shrink-0 self-start md:self-center"
                onClick={() => go({ module: next.module.key, view: "wizard", step: next.step.key })}
              >
                {tr("Continue setting up")}
                <ArrowRight />
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <h2 className="mb-3 font-heading text-[16.5px]">{tr("General")}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {general.map((m) => (
          <ModuleCard key={m.key} module={m} facts={facts} />
        ))}
      </ul>

      <div className="mb-3 mt-10 flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-[16.5px]">{tr("Modules")}</h2>
        <p className="text-[13.5px] text-muted">{tr("Off hides it from the menu")}</p>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rest.map((m) => (
          <ModuleCard key={m.key} module={m} facts={facts} />
        ))}
      </ul>
    </Page>
  );
}

function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className={cn("h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]", className)}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width]"
        style={{ width: `${value * 100}%` }}
      />
    </div>
  );
}

function progressLabel(m: ModuleDef, facts: SetupFacts | null, on: boolean) {
  if (!on) return { tone: "neutral" as const, text: tr("Off") };
  if (!m.steps.length) return { tone: "neutral" as const, text: tr("No settings") };
  const p = moduleProgress(m, facts);
  if (!p.total) return { tone: "neutral" as const, text: tr("Works with the defaults") };
  if (!facts) return { tone: "neutral" as const, text: "…" };
  if (p.done === p.total) return { tone: "good" as const, text: tr("Set up") };
  return { tone: "warn" as const, text: tr("{done} of {total} set up", { done: p.done, total: p.total }) };
}

function ModuleCard({ module: m, facts }: { module: ModuleDef; facts: SetupFacts | null }) {
  const { organization } = useReadySession();
  const on = isModuleOn(m, organization.modules);
  const Icon = ICONS[m.key];
  const label = progressLabel(m, facts, on);
  return (
    <li
      className={cn(
        "relative flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-4 transition-colors hover:border-line-strong md:px-5",
        !on && "bg-background/60",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)]",
            on ? "bg-primary-tint text-primary" : "bg-foreground/[0.05] text-muted",
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <Link
            to="/settings"
            search={{ module: m.key } as never}
            className="block text-[15.5px] font-medium after:absolute after:inset-0 after:rounded-[var(--radius-panel)] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
          >
            {m.title()}
          </Link>
          <p className="text-[13.5px] text-muted">{m.description()}</p>
        </div>
        {m.module ? (
          <div className="relative z-10">
            <ModuleSwitch module={m.module} label={m.title()} />
          </div>
        ) : null}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2">
        <StatusPill tone={label.tone}>{label.text}</StatusPill>
        {m.steps.length ? (
          <span className="text-[13px] text-muted">
            {trn(m.steps.filter((s) => !s.repeat).length, "{n} setting", "{n} settings")}
          </span>
        ) : null}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Module page
// ---------------------------------------------------------------------------

function ModulePage({
  module: m,
  search,
  go,
  facts,
}: {
  module: ModuleDef;
  search: Search;
  go: (s: Search, replace?: boolean) => void;
  facts: SetupFacts | null;
}) {
  const { organization } = useReadySession();
  const on = isModuleOn(m, organization.modules);
  const progress = moduleProgress(m, facts);
  // Open in the wizard while something is still to do, otherwise in the overview of all settings.
  const view: View = search.view ?? (search.step || progress.next ? "wizard" : "all");
  const Icon = ICONS[m.key];

  return (
    <Page>
      <PageHeader
        back={{ to: "/settings", label: tr("Settings") }}
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <Icon className="size-4" />
            {m.group === "general" ? tr("General") : tr("Module")}
          </span>
        }
        title={m.title()}
        description={m.description()}
        actions={
          <>
            {m.module ? (
              <label className="inline-flex h-10 items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-[14px]">
                {tr("In the menu")}
                <ModuleSwitch module={m.module} label={m.title()} />
              </label>
            ) : null}
            {m.open && on ? (
              <Button asChild variant="secondary">
                <Link to={m.open}>
                  {tr("Open {module}", { module: m.title() })}
                  <ArrowRight />
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {!on ? (
        <p className="mb-6 flex items-start gap-2 rounded-[var(--radius-control)] bg-foreground/[0.04] px-3 py-2.5 text-[14px] text-muted">
          <Info className="mt-0.5 size-4 shrink-0" />
          {tr(
            "This module is off and hidden from the menu. You can set it up already; switch it on when you start using it.",
          )}
        </p>
      ) : null}

      {!m.steps.length ? (
        <EmptyState
          title={tr("No settings for this module")}
          text={tr("It works as it is. Use the switch to show or hide it in the menu.")}
        />
      ) : (
        <>
          <div className="mb-6">
            <Segmented<View>
              label={tr("View")}
              value={view}
              onChange={(v) => go({ module: m.key, view: v }, true)}
              options={[
                { value: "wizard", label: tr("Step by step") },
                { value: "all", label: tr("All settings") },
              ]}
            />
          </div>
          {view === "wizard" ? (
            <Wizard module={m} stepKey={search.step} go={go} facts={facts} />
          ) : (
            <AllSettings module={m} facts={facts} go={go} />
          )}
        </>
      )}
    </Page>
  );
}

const DONE = "done";

function StatusIcon({ status, index, active }: { status: StepStatus; index: number; active: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold",
        status === "done"
          ? "bg-good text-white"
          : active
            ? "bg-primary text-white"
            : "border border-line-strong bg-surface text-muted",
      )}
      aria-hidden
    >
      {status === "done" ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
    </span>
  );
}

function statusText(s: StepStatus) {
  return s === "done" ? tr("Set up") : s === "open" ? tr("Still to do") : tr("Optional, the defaults work");
}

function Wizard({
  module: m,
  stepKey,
  go,
  facts,
}: {
  module: ModuleDef;
  stepKey?: string;
  go: (s: Search) => void;
  facts: SetupFacts | null;
}) {
  const steps = m.steps;
  const finished = stepKey === DONE;
  const index = finished
    ? steps.length
    : Math.max(
        0,
        steps.findIndex((s) => s.key === stepKey),
      );
  const step = steps[index];
  const to = (key: string) => go({ module: m.key, view: "wizard", step: key });
  const listRef = React.useRef<HTMLOListElement>(null);
  // On phones the steps scroll sideways: keep the current step in view.
  React.useEffect(() => {
    const id = requestAnimationFrame(() => {
      const list = listRef.current;
      const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
      if (!list || !active) return;
      const left = active.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
      list.scrollLeft = Math.max(0, left - (list.clientWidth - active.offsetWidth) / 2);
    });
    return () => cancelAnimationFrame(id);
  }, [index]);

  return (
    <div>
      <ol
        ref={listRef}
        className="relative -mx-4 mb-6 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
        aria-label={tr("Steps")}
      >
        {steps.map((s, i) => {
          const st = stepStatus(s, facts);
          const active = i === index;
          return (
            <li key={s.key} className="shrink-0">
              <button
                type="button"
                onClick={() => to(s.key)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13.5px] transition-colors",
                  active
                    ? "border-primary bg-primary-tint font-medium text-primary"
                    : "border-transparent text-muted hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                <StatusIcon status={st} index={i} active={active} />
                {s.title()}
                <span className="sr-only">, {statusText(st)}</span>
              </button>
            </li>
          );
        })}
        <li className="shrink-0">
          <button
            type="button"
            onClick={() => to(DONE)}
            aria-current={finished ? "step" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13.5px] transition-colors",
              finished
                ? "border-primary bg-primary-tint font-medium text-primary"
                : "border-transparent text-muted hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            <span
              className="grid size-6 place-items-center rounded-full border border-line-strong bg-surface"
              aria-hidden
            >
              <Check className="size-3.5" />
            </span>
            {tr("Wrap-up")}
          </button>
        </li>
      </ol>

      {finished || !step ? (
        <Finish module={m} facts={facts} go={go} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
            <div className="min-w-0">
              <StepHeader step={step} index={index} total={steps.length} facts={facts} />
              <Explanation step={step} className="mb-6 lg:hidden" collapsible />
              <StepBody step={step} />
            </div>
            <aside className="hidden lg:block">
              <div className="sticky top-6">
                <Explanation step={step} />
              </div>
            </aside>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {index > 0 ? (
              <Button variant="secondary" onClick={() => to(steps[index - 1].key)}>
                <ArrowLeft />
                {steps[index - 1].title()}
              </Button>
            ) : (
              <span />
            )}
            {index < steps.length - 1 ? (
              <Button onClick={() => to(steps[index + 1].key)}>
                {stepStatus(step, facts) === "open" ? tr("Skip for now") : tr("Next")}:{" "}
                {steps[index + 1].title()}
                <ArrowRight />
              </Button>
            ) : (
              <Button onClick={() => to(DONE)}>
                {tr("Finish")}
                <ArrowRight />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StepHeader({
  step,
  index,
  total,
  facts,
}: {
  step: StepDef;
  index: number;
  total: number;
  facts: SetupFacts | null;
}) {
  const { can } = useReadySession();
  const st = stepStatus(step, facts);
  return (
    <div className="mb-5">
      <p className="text-[13.5px] font-medium text-muted">
        {tr("Step {n} of {total}", { n: index + 1, total })}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="font-display text-[22px] md:text-[24px]">{step.title()}</h2>
        <StatusPill tone={st === "done" ? "good" : st === "open" ? "warn" : "neutral"}>
          {statusText(st)}
        </StatusPill>
        {!can(step.permission) ? (
          <span className="inline-flex items-center gap-1 text-[13px] text-muted">
            <Lock className="size-3.5" />
            {tr("Read only")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** What a setting means, what you can choose and what we advise. */
function Explanation({
  step,
  className,
  collapsible,
}: {
  step: StepDef;
  className?: string;
  collapsible?: boolean;
}) {
  const choices = step.choices?.() ?? [];
  const advice = step.advice?.();
  const body = (
    <div className="flex flex-col gap-4 px-4 pb-4 text-[14px] md:px-5">
      <div>
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted">
          {tr("What it means")}
        </h3>
        <p className="mt-1">{step.what()}</p>
      </div>
      {choices.length ? (
        <div>
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted">
            {tr("What you can choose")}
          </h3>
          <dl className="mt-1.5 flex flex-col gap-2">
            {choices.map((c) => (
              <div key={c.label}>
                <dt className="font-medium">{c.label}</dt>
                <dd className="text-muted">{c.effect}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {advice ? (
        <div className="flex gap-2 rounded-[var(--radius-control)] bg-primary-tint px-3 py-2.5 text-primary">
          <Lightbulb className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-semibold">{tr("Our advice")}: </span>
            {advice}
          </p>
        </div>
      ) : null}
    </div>
  );
  const frame = "rounded-[var(--radius-panel)] border border-line bg-surface";
  if (collapsible)
    return (
      <details className={cn(frame, "group", className)}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[14.5px] font-medium md:px-5">
          <span className="inline-flex items-center gap-2">
            <Info className="size-4 text-primary" />
            {tr("Explanation")}
          </span>
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        {body}
      </details>
    );
  return (
    <div className={cn(frame, className)}>
      <h2 className="flex items-center gap-2 px-4 pb-2 pt-4 text-[14.5px] font-semibold md:px-5">
        <Info className="size-4 text-primary" />
        {tr("Explanation")}
      </h2>
      {body}
    </div>
  );
}

function Finish({
  module: m,
  facts,
  go,
}: {
  module: ModuleDef;
  facts: SetupFacts | null;
  go: (s: Search) => void;
}) {
  const { organization } = useReadySession();
  const p = moduleProgress(m, facts);
  const next = nextStep(facts, organization.modules);
  const nextOther = next && next.module.key !== m.key ? next : null;
  const complete = p.done === p.total;
  return (
    <div className="max-w-[760px]">
      <h2 className="font-display text-[22px] md:text-[24px]">
        {complete ? tr("{module} is set up", { module: m.title() }) : tr("Almost there")}
      </h2>
      <p className="mt-1 text-[15px] text-muted">
        {complete
          ? tr("Every setting can still be changed later, here or under All settings.")
          : tr(
              "Some steps are still open. The module works, but the steps below decide whether it checks what you expect.",
            )}
      </p>
      <ul className="mt-5 divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
        {m.steps.map((s, i) => {
          const st = stepStatus(s, facts);
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => go({ module: m.key, view: "wizard", step: s.key })}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-foreground/[0.03] md:px-5"
              >
                {st === "done" ? (
                  <span className="grid size-6 place-items-center rounded-full bg-good text-white">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                ) : (
                  <Circle className={cn("size-6", st === "open" ? "text-warn" : "text-faint")} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">
                    {i + 1}. {s.title()}
                  </span>
                  <span className="block text-[13px] text-muted">{statusText(st)}</span>
                </span>
                <ArrowRight className="size-4 text-faint" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        {nextOther ? (
          <Button
            onClick={() => go({ module: nextOther.module.key, view: "wizard", step: nextOther.step.key })}
          >
            {tr("Next module: {module}", { module: nextOther.module.title() })}
            <ArrowRight />
          </Button>
        ) : null}
        {m.open && isModuleOn(m, organization.modules) ? (
          <Button asChild variant="secondary">
            <Link to={m.open}>{tr("Open {module}", { module: m.title() })}</Link>
          </Button>
        ) : null}
        <Button variant="quiet" onClick={() => go({})}>
          {tr("Back to settings")}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// All settings of a module on one page
// ---------------------------------------------------------------------------

function AllSettings({
  module: m,
  facts,
  go,
}: {
  module: ModuleDef;
  facts: SetupFacts | null;
  go: (s: Search) => void;
}) {
  return (
    <div className="flex flex-col gap-12">
      {m.steps.map((s) => {
        const st = stepStatus(s, facts);
        return (
          <section key={s.key} id={`setting-${s.key}`} className="scroll-mt-6">
            <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-heading text-[18px]">{s.title()}</h2>
              {st !== "optional" ? (
                <StatusPill tone={st === "done" ? "good" : "warn"}>{statusText(st)}</StatusPill>
              ) : null}
            </div>
            <p className="mb-2 max-w-[70ch] text-[14px] text-muted">{s.what()}</p>
            <button
              type="button"
              onClick={() => go({ module: m.key, view: "wizard", step: s.key })}
              className="mb-4 inline-flex min-h-9 items-center gap-1 text-[13.5px] font-medium text-primary hover:underline"
            >
              <Info className="size-3.5" />
              {tr("Explanation and choices")}
            </button>
            <StepBody step={s} />
          </section>
        );
      })}
    </div>
  );
}
