import * as React from "react";
import { Printer } from "lucide-react";
import { useRows } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Loading } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  computeReport,
  monthRange,
  pct,
  plural,
  recentMonths,
  type MonthRange,
  type ReportData,
} from "./compute";
import { tr, trn } from "@/lib/i18n";

export function ReportsPage() {
  const { organization } = useReadySession();
  const now = today();
  const months = React.useMemo(() => recentMonths(now), [now]);
  // In the first week of a month the running month says little: open on the last full month.
  const [month, setMonth] = React.useState(
    Number(now.slice(8, 10)) <= 7 && months[1] ? months[1] : months[0],
  );
  const range = React.useMemo(() => monthRange(month, now), [month, now]);

  const findings = useRows("findings");
  const actions = useRows("actions");
  const complaints = useRows("complaints");
  const lab = useRows("lab_results");
  const measurements = useRows("measurements");
  const points = useRows("control_points");
  const suppliers = useRows("suppliers");
  const equipment = useRows("equipment");
  const queries = [findings, actions, complaints, lab, measurements, points, suppliers, equipment];
  const loading = queries.some((q) => q.isLoading);

  const data = React.useMemo(
    () =>
      loading
        ? null
        : computeReport(
            {
              findings: findings.data ?? [],
              actions: actions.data ?? [],
              complaints: complaints.data ?? [],
              lab_results: lab.data ?? [],
              measurements: measurements.data ?? [],
              control_points: points.data ?? [],
              suppliers: suppliers.data ?? [],
              equipment: equipment.data ?? [],
            },
            range,
          ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loading, range, ...queries.map((q) => q.data)],
  );

  return (
    <Page>
      <PageHeader
        eyebrow={organization.name}
        title={tr("Quality report")}
        description={`${range.label}${range.running ? `, up to ${formatDate(range.asOf)}` : ""}`}
        actions={
          <>
            <div className="w-full sm:w-48">
              <label htmlFor="report-month" className="sr-only">
                {tr("Month")}
              </label>
              <NativeSelect
                id="report-month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="h-10"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthRange(m, now).label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer />
              {tr("Print or save as PDF")}
            </Button>
          </>
        }
      />
      {loading || !data ? <Loading /> : <ReportBody data={data} range={range} />}
    </Page>
  );
}

function ReportBody({ data, range }: { data: ReportData; range: MonthRange }) {
  const { agent, actions, complaints, lab, haccp, suppliers, equipment } = data;
  const haccpShare = pct(haccp.recorded, haccp.expected);

  return (
    <article className="rounded-[var(--radius-panel)] border border-line bg-surface px-5 py-6 md:px-10 md:py-9 print:rounded-none print:border-0 print:p-0">
      <ReportSection title={tr("Summary")} lead={summaryLead(data)}>
        <p className="max-w-[68ch] text-[15px] leading-relaxed">{summaryText(data, range)}</p>
      </ReportSection>

      <ReportSection
        title={tr("Quality agent")}
        lead={
          agent.total
            ? tr("The agent raised {findings} and handled {n} of them itself ({pct}%).", {
                findings: plural(agent.total, "finding"),
                n: agent.byAgent,
                pct: pct(agent.byAgent, agent.total),
              })
            : tr("The agent raised no findings this month.")
        }
      >
        <Figures
          items={[
            {
              label: tr("Critical"),
              value: agent.bySeverity.critical,
              tone: agent.bySeverity.critical ? "bad" : undefined,
            },
            { label: tr("Attention"), value: agent.bySeverity.warning },
            { label: tr("For information"), value: agent.bySeverity.info },
            { label: tr("Handled by the agent"), value: agent.byAgent },
            { label: tr("Accepted or resolved by people"), value: agent.byPeople },
            { label: tr("Still open"), value: agent.open },
          ]}
        />
      </ReportSection>

      <ReportSection
        title={tr("Actions")}
        lead={tr(
          range.running
            ? "{actions} opened and {closed} closed, {overdue} overdue at the report date."
            : "{actions} opened and {closed} closed, {overdue} overdue at month end.",
          {
            actions: plural(actions.opened, "action"),
            closed: actions.closed,
            overdue: actions.overdue.length,
          },
        )}
      >
        <Figures
          items={[
            { label: tr("Opened"), value: actions.opened },
            { label: tr("Closed"), value: actions.closed },
            {
              label: tr("Overdue"),
              value: actions.overdue.length,
              tone: actions.overdue.length ? "bad" : undefined,
            },
            { label: tr("Average days to close"), value: actions.avgDaysToClose ?? "-" },
          ]}
        />
        {actions.overdue.length ? (
          <ItemList
            title={tr("Overdue")}
            items={actions.overdue.map((a) => ({
              key: a.id,
              ref: a.number,
              text: a.title,
              meta: `${tr("due {date}", { date: formatShortDate(a.due_date) })}${a.food_safety ? tr(", food safety") : ""}`,
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title={tr("Complaints")}
        lead={
          complaints.total
            ? tr("{complaints} received, {n} related to food safety.", {
                complaints: plural(complaints.total, "complaint"),
                n: complaints.foodSafety,
              })
            : tr("No complaints were received this month.")
        }
      >
        {complaints.total ? <CategoryChart rows={complaints.byCategory} /> : null}
      </ReportSection>

      <ReportSection
        title={tr("Lab results")}
        lead={
          lab.evaluated
            ? trn(
                lab.evaluated,
                "{within} of {n} lab result was within specification ({pct}%).",
                "{within} of {n} lab results were within specification ({pct}%).",
                { within: lab.within, pct: pct(lab.within, lab.evaluated) },
              )
            : tr("No lab results were evaluated this month.")
        }
      >
        <Figures
          items={[
            { label: tr("Within specification"), value: lab.within },
            {
              label: tr("Out of specification"),
              value: lab.outOfSpec.length,
              tone: lab.outOfSpec.length ? "bad" : undefined,
            },
            { label: tr("Still to evaluate"), value: lab.pending },
          ]}
        />
        {lab.outOfSpec.length ? (
          <ItemList
            title={tr("Out of specification")}
            items={lab.outOfSpec.map((l) => ({
              key: l.id,
              ref: l.number,
              text: l.product,
              meta: [
                l.batch ? tr("batch {batch}", { batch: l.batch }) : null,
                tr("sampled {date}", { date: formatShortDate(l.sampled_on) }),
                l.laboratory,
              ]
                .filter(Boolean)
                .join(", "),
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title={tr("HACCP monitoring")}
        lead={
          haccp.expected
            ? tr(
                "{recorded} of {expected} expected monitoring records were made ({pct}%), with {deviations}.",
                {
                  recorded: haccp.recorded,
                  expected: haccp.expected,
                  pct: haccpShare,
                  deviations: plural(haccp.deviations.length, "deviation"),
                },
              )
            : tr("No monitoring records were made this month.")
        }
      >
        <Figures
          items={[
            { label: tr("Recorded"), value: haccp.recorded },
            { label: tr("Expected"), value: haccp.expected },
            { label: tr("Production days"), value: haccp.days },
            {
              label: tr("Deviations"),
              value: haccp.deviations.length,
              tone: haccp.deviations.length ? "bad" : undefined,
            },
          ]}
        />
        <p className="mt-3 text-[13px] text-muted">
          {tr("Expected is the required frequency per day times the days with any records.")}
        </p>
        {haccp.deviations.length ? (
          <ItemList
            title={tr("Deviations")}
            items={haccp.deviations.map(({ measurement: m, point: cp }) => ({
              key: m.id,
              ref: cp.code,
              text: tr("{name}, batch {batch}", { name: cp.name, batch: m.batch }),
              meta: [
                m.value !== null ? `${m.value} ${cp.unit ?? ""}`.trim() : tr("failed"),
                formatShortDate(m.measured_at.slice(0, 10)),
                m.measured_by,
              ].join(", "),
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title={tr("Suppliers and equipment")}
        lead={`${
          suppliers.expired.length
            ? trn(
                suppliers.expired.length,
                "{n} supplier certificate has expired, ",
                "{n} supplier certificates have expired, ",
              )
            : ""
        }${trn(suppliers.expiring.length, "{n} supplier certificate expires in the next 60 days", "{n} supplier certificates expire in the next 60 days")}${trn(equipment.overdue.length, " and {n} calibration is overdue.", " and {n} calibrations are overdue.")}`}
        last
      >
        {suppliers.expired.length ? (
          <ItemList
            title={tr("Certificates expired")}
            items={suppliers.expired.map((c) => ({
              key: `x-${c.supplier.id}-${c.scheme}`,
              text: c.supplier.name,
              meta: tr("{scheme}, expired {date}", { scheme: c.scheme, date: formatDate(c.valid_until) }),
            }))}
          />
        ) : null}
        {suppliers.expiring.length ? (
          <ItemList
            title={tr("Certificates expiring")}
            items={suppliers.expiring.map((c) => ({
              key: `${c.supplier.id}-${c.scheme}`,
              text: c.supplier.name,
              meta: tr("{scheme}, valid until {date}", { scheme: c.scheme, date: formatDate(c.valid_until) }),
            }))}
          />
        ) : null}
        {equipment.overdue.length ? (
          <ItemList
            title={tr("Calibrations overdue")}
            items={equipment.overdue.map((e) => ({
              key: e.id,
              ref: e.code,
              text: e.name,
              meta: [tr("due {date}", { date: formatDate(e.next_due_on) }), e.location]
                .filter(Boolean)
                .join(", "),
            }))}
          />
        ) : null}
        {!suppliers.expiring.length && !suppliers.expired.length && !equipment.overdue.length ? (
          <p className="text-[14px] text-muted">{tr("Nothing to follow up.")}</p>
        ) : null}
      </ReportSection>
    </article>
  );
}

function summaryLead(d: ReportData) {
  const open =
    d.actions.overdue.length +
    d.lab.outOfSpec.length +
    d.haccp.deviations.length +
    d.equipment.overdue.length +
    d.suppliers.expiring.length +
    d.suppliers.expired.length;
  return open
    ? trn(open, "{n} point needs follow-up.", "{n} points need follow-up.")
    : tr("Nothing needs follow-up.");
}

function summaryText(d: ReportData, r: MonthRange) {
  const parts: string[] = [];
  parts.push(
    tr(
      d.complaints.total
        ? "In {month} the team received {complaints} ({foodSafety} related to food safety), opened {actions} and closed {closed}."
        : "In {month} the team received {complaints}, opened {actions} and closed {closed}.",
      {
        month: r.label,
        complaints: plural(d.complaints.total, "complaint"),
        foodSafety: d.complaints.foodSafety,
        actions: plural(d.actions.opened, "action"),
        closed: d.actions.closed,
      },
    ),
  );
  if (d.lab.evaluated)
    parts.push(
      tr("{within} of {n} lab results were within specification.", {
        within: d.lab.within,
        n: d.lab.evaluated,
      }),
    );
  if (d.haccp.expected)
    parts.push(
      tr("HACCP monitoring reached {pct}% of the required records, with {deviations}.", {
        pct: pct(d.haccp.recorded, d.haccp.expected),
        deviations: plural(d.haccp.deviations.length, "deviation"),
      }),
    );
  if (d.agent.total)
    parts.push(
      tr("The quality agent raised {findings}, of which it handled {n} itself.", {
        findings: plural(d.agent.total, "finding"),
        n: d.agent.byAgent,
      }),
    );
  const follow: string[] = [];
  if (d.actions.overdue.length) follow.push(plural(d.actions.overdue.length, "overdue action"));
  if (d.equipment.overdue.length) follow.push(plural(d.equipment.overdue.length, "overdue calibration"));
  if (d.suppliers.expired.length) follow.push(plural(d.suppliers.expired.length, "expired certificate"));
  if (d.suppliers.expiring.length) follow.push(plural(d.suppliers.expiring.length, "expiring certificate"));
  if (follow.length) parts.push(tr("To follow up: {items}.", { items: joinAnd(follow) }));
  return parts.join(" ");
}

function joinAnd(items: string[]) {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")}${tr(" and ")}${items[items.length - 1]}`;
}

function ReportSection({
  title,
  lead,
  children,
  last,
}: {
  title: string;
  lead: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <section
      className={cn("break-inside-avoid border-line py-6 first:pt-0", !last && "border-b", last && "pb-0")}
    >
      <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
      <p className="num mt-1 text-[15px] text-muted">{lead}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Figures({ items }: { items: { label: string; value: number | string; tone?: "bad" }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-[13px] text-muted">{i.label}</dt>
          <dd
            className={cn("num mt-0.5 text-[22px] font-medium leading-tight", i.tone === "bad" && "text-bad")}
          >
            {i.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ItemList({
  title,
  items,
}: {
  title: string;
  items: { key: string; ref?: string; text: string; meta?: string }[];
}) {
  return (
    <div className="mt-5">
      <h3 className="text-[14px] font-medium">{title}</h3>
      <ul className="mt-1.5 divide-y divide-line border-y border-line">
        {items.map((i) => (
          <li
            key={i.key}
            className="flex flex-col gap-0.5 py-2.5 text-[14px] sm:flex-row sm:items-baseline sm:gap-3"
          >
            <span className="min-w-0 flex-1">
              {i.ref ? <span className="num mr-2 text-muted">{i.ref}</span> : null}
              {i.text}
            </span>
            {i.meta ? <span className="num text-[13.5px] text-muted sm:text-right">{i.meta}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars, label and count above each bar so it reads at phone width. "Other" sits last, in grey. */
function CategoryChart({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  const rowH = 38;
  return (
    <figure>
      <svg
        role="img"
        aria-label={`${tr("Complaints by category")}: ${rows.map((r) => `${tr(r.label)} ${r.count}`).join(", ")}`}
        width="100%"
        height={rows.length * rowH}
        className="block overflow-visible text-[13.5px]"
      >
        {rows.map((r, i) => {
          const y = i * rowH;
          const other = r.label === "Other";
          return (
            <g key={r.label}>
              <text x="0" y={y + 14} fill="var(--ink)">
                {tr(r.label)}
              </text>
              <text
                x="100%"
                y={y + 14}
                textAnchor="end"
                fill="var(--ink-muted)"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {r.count}
              </text>
              <rect x="0" y={y + 21} width="100%" height="8" rx="4" fill="var(--mint)" />
              <rect
                x="0"
                y={y + 21}
                width={`${(r.count / max) * 100}%`}
                height="8"
                rx="4"
                fill={other ? "var(--ink-faint)" : "var(--petrol)"}
              />
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">{tr("Complaints by category")}</figcaption>
    </figure>
  );
}
