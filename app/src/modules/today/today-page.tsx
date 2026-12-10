import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { useRows } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, Section, EmptyState } from "@/components/app/page";
import { RecordList, RecordRow } from "@/components/app/records";
import { FindingList, sortFindings } from "@/modules/agent/finding-item";
import { ACTION_STATUS, HOLD_STATUS, LAB_STATUS, TASK_STATUS } from "@/domain/status";
import { ago, dueLabel, formatShortDate, today } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dateLocale, tr, trn } from "@/lib/i18n";

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n: number) => (n <= 10 ? tr(WORDS[n]) : String(n));

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? tr("Good morning") : h < 18 ? tr("Good afternoon") : tr("Good evening");
}

export function TodayPage() {
  const { me, can, organization } = useReadySession();
  const agentOn = organization.modules.agent !== false;
  const findings = useRows("findings").data ?? [];
  const runs = useRows("agent_runs", { order: { column: "started_at", ascending: false } }).data ?? [];
  const actions = useRows("actions").data ?? [];
  const tasks = useRows("tasks").data ?? [];
  const holds = useRows("holds").data ?? [];
  const lab = useRows("lab_results").data ?? [];
  const complaints = useRows("complaints").data ?? [];

  const open = agentOn ? sortFindings(findings.filter((f) => f.status === "open")) : [];
  const attention = open.filter((f) => f.severity !== "info");
  const lastRun = runs[0];
  const handledByAgent = findings.filter(
    (f) => f.status === "resolved" && f.handled_by === "Quality agent",
  ).length;

  const t = today();
  const in7 = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const myActions = actions.filter(
    (a) => a.owner_id === me.id && (a.status === "open" || a.status === "draft"),
  );
  const toVerify = can("actions.verify") ? actions.filter((a) => a.status === "in_review") : [];
  const myTasks = tasks.filter(
    (x) => x.status === "planned" && x.due_date <= in7 && (x.assignee_id === me.id || !x.assignee_id),
  );
  const decisions = can("holds.decide")
    ? holds.filter((h) => h.status === "on_hold" || h.status === "under_review")
    : [];
  const toEvaluate = can("lab.evaluate") ? lab.filter((l) => l.status === "pending") : [];

  const n = attention.length;
  const headline =
    n === 0
      ? tr("Everything is checked. Nothing needs you right now.")
      : trn(n, "{word} thing needs your attention today.", "{word} things need your attention today.", {
          word: word(n),
        });

  const recent30 = lab.filter(
    (l) => l.status !== "pending" && Date.parse(l.sampled_on) > Date.now() - 90 * 86_400_000,
  );
  const withinPct = recent30.length
    ? Math.round((recent30.filter((l) => l.status === "within_spec").length / recent30.length) * 100)
    : null;
  const stats = [
    {
      label: tr("Open actions"),
      value: actions.filter((a) => a.status === "open" || a.status === "in_review").length,
      to: "/actions",
    },
    {
      label: tr("Overdue actions"),
      value: actions.filter(
        (a) => (a.status === "open" || a.status === "draft") && a.due_date && a.due_date < t,
      ).length,
      to: "/actions",
      bad: true,
    },
    {
      label: tr("On hold"),
      value: holds.filter((h) => h.status === "on_hold" || h.status === "under_review").length,
      to: "/holds",
    },
    {
      label: tr("Open complaints"),
      value: complaints.filter((c) => c.status !== "closed").length,
      to: "/complaints",
    },
    { label: tr("Lab within spec, 90 days"), value: withinPct === null ? "-" : `${withinPct}%`, to: "/lab" },
  ];

  const workCount =
    myActions.length + toVerify.length + myTasks.length + decisions.length + toEvaluate.length;

  return (
    <Page>
      <div className="mb-7 md:mb-9">
        <p className="text-[14px] text-muted">
          {tr("{greeting}, {name}. It is {date}.", {
            greeting: greeting(),
            name: me.full_name.split(" ")[0],
            date: format(new Date(), "EEEE d MMMM", { locale: dateLocale() }),
          })}
        </p>
        <h1 className="mt-2 max-w-[20ch] font-display text-[30px] md:text-[44px]">{headline}</h1>
        <p className="mt-4 max-w-[60ch] text-[15px] text-muted">
          {lastRun
            ? trn(
                handledByAgent,
                "The quality agent checked everything {ago}. It handled {n} routine item on its own; what is left needs a person.",
                "The quality agent checked everything {ago}. It handled {n} routine items on its own; what is left needs a person.",
                { ago: ago(lastRun.started_at) },
              )
            : tr("The quality agent has not run yet.")}{" "}
          <Link to="/agent" className="text-primary underline-offset-4 hover:underline">
            {tr("See all findings")}
          </Link>
        </p>
      </div>

      <section aria-label={tr("At a glance")} className="mb-10">
        <ul className="scroll-fade-x -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-5 md:gap-px md:overflow-hidden md:rounded-[var(--radius-panel)] md:border md:border-line md:bg-line md:px-0">
          {stats.map((s) => (
            <li
              key={s.label}
              className="min-w-[132px] shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface md:min-w-0 md:rounded-none md:border-0"
            >
              <Link
                to={s.to}
                className="group block h-full px-3.5 py-3 transition-colors md:px-5 md:py-4 hover:bg-primary-tint/40 focus-visible:outline-offset-[-2px]"
              >
                <span
                  className={cn(
                    "num block font-display text-[22px] leading-none text-primary md:text-[28px]",
                    s.bad && Number(s.value) > 0 && "text-bad",
                  )}
                >
                  {s.value}
                </span>
                <span className="mt-2 block text-[13px] text-muted group-hover:text-foreground">
                  {s.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {attention.length ? (
        <Section
          title={tr("Needs attention")}
          aside={
            open.length > attention.length
              ? tr("{n} more for information", { n: open.length - attention.length })
              : undefined
          }
        >
          <FindingList findings={attention.slice(0, 5)} compact />
          {attention.length > 5 ? (
            <Button asChild variant="secondary" className="mt-3">
              <Link to="/agent">{tr("{n} more", { n: attention.length - 5 })}</Link>
            </Button>
          ) : null}
        </Section>
      ) : null}

      <Section
        title={tr("Your work")}
        aside={workCount ? trn(workCount, "{n} item", "{n} items") : undefined}
        className="mt-10"
      >
        {workCount === 0 ? (
          <EmptyState
            title={tr("Nothing assigned to you this week")}
            text={tr("New actions and tasks for you will show up here.")}
          />
        ) : (
          <RecordList>
            {decisions.map((h) => (
              <RecordRow
                key={h.id}
                to="/holds/$id"
                params={{ id: h.id }}
                reference={h.number}
                title={tr("Decide: {item}", { item: h.item })}
                meta={tr("Batch {batch}, {reason}", { batch: h.batch, reason: tr(h.reason).toLowerCase() })}
                status={HOLD_STATUS[h.status]}
              />
            ))}
            {toEvaluate.map((l) => (
              <RecordRow
                key={l.id}
                to="/lab/$id"
                params={{ id: l.id }}
                reference={l.number}
                title={tr("Evaluate: {product}", { product: l.product })}
                meta={tr("Received {date}", { date: formatShortDate(l.received_on) })}
                status={LAB_STATUS[l.status]}
              />
            ))}
            {toVerify.map((a) => (
              <RecordRow
                key={a.id}
                to="/actions/$id"
                params={{ id: a.id }}
                reference={a.number}
                title={tr("Verify: {title}", { title: a.title })}
                meta={tr("Ready for verification")}
                status={ACTION_STATUS[a.status]}
              />
            ))}
            {myActions.map((a) => (
              <RecordRow
                key={a.id}
                to="/actions/$id"
                params={{ id: a.id }}
                reference={a.number}
                title={a.title}
                meta={dueLabel(a.due_date)}
                status={ACTION_STATUS[a.status]}
                tone={a.due_date && a.due_date < t ? "bad" : undefined}
              />
            ))}
            {myTasks.map((x) => (
              <RecordRow
                key={x.id}
                to="/schedule"
                title={x.title}
                meta={dueLabel(x.due_date)}
                status={TASK_STATUS[x.status]}
                tone={x.due_date < t ? "bad" : undefined}
              />
            ))}
          </RecordList>
        )}
      </Section>
    </Page>
  );
}
