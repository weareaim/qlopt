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
        title="Quality report"
        description={`${range.label}${range.running ? `, up to ${formatDate(range.asOf)}` : ""}`}
        actions={
          <>
            <div className="w-full sm:w-48">
              <label htmlFor="report-month" className="sr-only">
                Month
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
              Print or save as PDF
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
      <ReportSection title="Summary" lead={summaryLead(data)}>
        <p className="max-w-[68ch] text-[15px] leading-relaxed">{summaryText(data, range)}</p>
      </ReportSection>

      <ReportSection
        title="Quality agent"
        lead={
          agent.total
            ? `The agent raised ${plural(agent.total, "finding")} and handled ${agent.byAgent} of them itself (${pct(agent.byAgent, agent.total)}%).`
            : "The agent raised no findings this month."
        }
      >
        <Figures
          items={[
            {
              label: "Critical",
              value: agent.bySeverity.critical,
              tone: agent.bySeverity.critical ? "bad" : undefined,
            },
            { label: "Attention", value: agent.bySeverity.warning },
            { label: "For information", value: agent.bySeverity.info },
            { label: "Handled by the agent", value: agent.byAgent },
            { label: "Accepted or resolved by people", value: agent.byPeople },
            { label: "Still open", value: agent.open },
          ]}
        />
      </ReportSection>

      <ReportSection
        title="Actions"
        lead={`${plural(actions.opened, "action")} opened and ${actions.closed} closed, ${actions.overdue.length} overdue at ${range.running ? "the report date" : "month end"}.`}
      >
        <Figures
          items={[
            { label: "Opened", value: actions.opened },
            { label: "Closed", value: actions.closed },
            {
              label: "Overdue",
              value: actions.overdue.length,
              tone: actions.overdue.length ? "bad" : undefined,
            },
            { label: "Average days to close", value: actions.avgDaysToClose ?? "-" },
          ]}
        />
        {actions.overdue.length ? (
          <ItemList
            title="Overdue"
            items={actions.overdue.map((a) => ({
              key: a.id,
              ref: a.number,
              text: a.title,
              meta: `due ${formatShortDate(a.due_date)}${a.food_safety ? ", food safety" : ""}`,
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title="Complaints"
        lead={
          complaints.total
            ? `${plural(complaints.total, "complaint")} received, ${complaints.foodSafety} related to food safety.`
            : "No complaints were received this month."
        }
      >
        {complaints.total ? <CategoryChart rows={complaints.byCategory} /> : null}
      </ReportSection>

      <ReportSection
        title="Lab results"
        lead={
          lab.evaluated
            ? `${lab.within} of ${plural(lab.evaluated, "lab result")} ${lab.evaluated === 1 ? "was" : "were"} within specification (${pct(lab.within, lab.evaluated)}%).`
            : "No lab results were evaluated this month."
        }
      >
        <Figures
          items={[
            { label: "Within specification", value: lab.within },
            {
              label: "Out of specification",
              value: lab.outOfSpec.length,
              tone: lab.outOfSpec.length ? "bad" : undefined,
            },
            { label: "Still to evaluate", value: lab.pending },
          ]}
        />
        {lab.outOfSpec.length ? (
          <ItemList
            title="Out of specification"
            items={lab.outOfSpec.map((l) => ({
              key: l.id,
              ref: l.number,
              text: l.product,
              meta: [
                l.batch ? `batch ${l.batch}` : null,
                `sampled ${formatShortDate(l.sampled_on)}`,
                l.laboratory,
              ]
                .filter(Boolean)
                .join(", "),
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title="HACCP monitoring"
        lead={
          haccp.expected
            ? `${haccp.recorded} of ${haccp.expected} expected monitoring records were made (${haccpShare}%), with ${plural(haccp.deviations.length, "deviation")}.`
            : "No monitoring records were made this month."
        }
      >
        <Figures
          items={[
            { label: "Recorded", value: haccp.recorded },
            { label: "Expected", value: haccp.expected },
            { label: "Production days", value: haccp.days },
            {
              label: "Deviations",
              value: haccp.deviations.length,
              tone: haccp.deviations.length ? "bad" : undefined,
            },
          ]}
        />
        <p className="mt-3 text-[13px] text-muted">
          Expected is the required frequency per day times the days with any records.
        </p>
        {haccp.deviations.length ? (
          <ItemList
            title="Deviations"
            items={haccp.deviations.map(({ measurement: m, point: cp }) => ({
              key: m.id,
              ref: cp.code,
              text: `${cp.name}, batch ${m.batch}`,
              meta: [
                m.value !== null ? `${m.value} ${cp.unit ?? ""}`.trim() : "failed",
                formatShortDate(m.measured_at.slice(0, 10)),
                m.measured_by,
              ].join(", "),
            }))}
          />
        ) : null}
      </ReportSection>

      <ReportSection
        title="Suppliers and equipment"
        lead={`${suppliers.expired.length ? `${plural(suppliers.expired.length, "supplier certificate")} ${suppliers.expired.length === 1 ? "has" : "have"} expired, ` : ""}${plural(suppliers.expiring.length, "supplier certificate")} ${suppliers.expiring.length === 1 ? "expires" : "expire"} in the next 60 days and ${plural(equipment.overdue.length, "calibration")} ${equipment.overdue.length === 1 ? "is" : "are"} overdue.`}
        last
      >
        {suppliers.expired.length ? (
          <ItemList
            title="Certificates expired"
            items={suppliers.expired.map((c) => ({
              key: `x-${c.supplier.id}-${c.scheme}`,
              text: c.supplier.name,
              meta: `${c.scheme}, expired ${formatDate(c.valid_until)}`,
            }))}
          />
        ) : null}
        {suppliers.expiring.length ? (
          <ItemList
            title="Certificates expiring"
            items={suppliers.expiring.map((c) => ({
              key: `${c.supplier.id}-${c.scheme}`,
              text: c.supplier.name,
              meta: `${c.scheme}, valid until ${formatDate(c.valid_until)}`,
            }))}
          />
        ) : null}
        {equipment.overdue.length ? (
          <ItemList
            title="Calibrations overdue"
            items={equipment.overdue.map((e) => ({
              key: e.id,
              ref: e.code,
              text: e.name,
              meta: [`due ${formatDate(e.next_due_on)}`, e.location].filter(Boolean).join(", "),
            }))}
          />
        ) : null}
        {!suppliers.expiring.length && !suppliers.expired.length && !equipment.overdue.length ? (
          <p className="text-[14px] text-muted">Nothing to follow up.</p>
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
    ? `${plural(open, "point")} need${open === 1 ? "s" : ""} follow-up.`
    : "Nothing needs follow-up.";
}

function summaryText(d: ReportData, r: MonthRange) {
  const parts: string[] = [];
  parts.push(
    `In ${r.label} the team received ${plural(d.complaints.total, "complaint")}${d.complaints.total ? ` (${d.complaints.foodSafety} related to food safety)` : ""}, opened ${plural(d.actions.opened, "action")} and closed ${d.actions.closed}.`,
  );
  if (d.lab.evaluated)
    parts.push(`${d.lab.within} of ${d.lab.evaluated} lab results were within specification.`);
  if (d.haccp.expected)
    parts.push(
      `HACCP monitoring reached ${pct(d.haccp.recorded, d.haccp.expected)}% of the required records, with ${plural(d.haccp.deviations.length, "deviation")}.`,
    );
  if (d.agent.total)
    parts.push(
      `The quality agent raised ${plural(d.agent.total, "finding")}, of which it handled ${d.agent.byAgent} itself.`,
    );
  const follow: string[] = [];
  if (d.actions.overdue.length) follow.push(plural(d.actions.overdue.length, "overdue action"));
  if (d.equipment.overdue.length) follow.push(plural(d.equipment.overdue.length, "overdue calibration"));
  if (d.suppliers.expired.length) follow.push(plural(d.suppliers.expired.length, "expired certificate"));
  if (d.suppliers.expiring.length) follow.push(plural(d.suppliers.expiring.length, "expiring certificate"));
  if (follow.length) parts.push(`To follow up: ${joinAnd(follow)}.`);
  return parts.join(" ");
}

function joinAnd(items: string[]) {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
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
        aria-label={`Complaints by category: ${rows.map((r) => `${r.label} ${r.count}`).join(", ")}`}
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
                {r.label}
              </text>
              <text
                x="100%"
                y={y + 14}
                textAnchor="end"
                fill="var(--stone)"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {r.count}
              </text>
              <rect x="0" y={y + 21} width="100%" height="8" rx="4" fill="var(--porcelain)" />
              <rect
                x="0"
                y={y + 21}
                width={`${(r.count / max) * 100}%`}
                height="8"
                rx="4"
                fill={other ? "var(--mist)" : "var(--spruce)"}
              />
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">Complaints by category</figcaption>
    </figure>
  );
}
