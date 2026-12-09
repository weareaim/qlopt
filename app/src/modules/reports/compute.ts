// Pure calculations for the monthly quality report. Everything is derived from rows, nothing is stored.
import type {
  Action,
  Complaint,
  ControlPoint,
  Equipment,
  Finding,
  LabResult,
  Measurement,
  Severity,
  Supplier,
} from "@/domain/types";
import { getLocale, trn } from "@/lib/i18n";

const DAY = 86_400_000;

export interface MonthRange {
  key: string; // YYYY-MM
  start: string; // YYYY-MM-DD
  end: string; // last day of the month
  /** The day the report looks from: month end, or today for the running month. */
  asOf: string;
  label: string; // "November 2026"
  running: boolean;
}

export function monthRange(key: string, todayIso: string): MonthRange {
  const [y, m] = key.split("-").map(Number);
  const start = `${key}-01`;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${key}-${String(last).padStart(2, "0")}`;
  const running = todayIso >= start && todayIso <= end;
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleString(getLocale() === "nl" ? "nl-NL" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { key, start, end, asOf: running ? todayIso : end, label, running };
}

/** The current month and the eleven before it, newest first. */
export function recentMonths(todayIso: string, count = 12): string[] {
  const [y, m] = todayIso.split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

const day = (v: string | null | undefined) => (v ? v.slice(0, 10) : null);
const inRange = (v: string | null | undefined, r: MonthRange) => {
  const d = day(v);
  return !!d && d >= r.start && d <= r.end;
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export interface ReportData {
  agent: {
    total: number;
    bySeverity: Record<Severity, number>;
    byAgent: number;
    byPeople: number;
    open: number;
  };
  actions: { opened: number; closed: number; overdue: Action[]; avgDaysToClose: number | null };
  complaints: { total: number; byCategory: { label: string; count: number }[]; foodSafety: number };
  lab: { evaluated: number; within: number; pending: number; outOfSpec: LabResult[] };
  haccp: {
    recorded: number;
    expected: number;
    days: number;
    deviations: { measurement: Measurement; point: ControlPoint }[];
  };
  suppliers: {
    expiring: { supplier: Supplier; scheme: string; valid_until: string }[];
    expired: { supplier: Supplier; scheme: string; valid_until: string }[];
  };
  equipment: { overdue: Equipment[] };
}

export interface ReportInput {
  findings: Finding[];
  actions: Action[];
  complaints: Complaint[];
  lab_results: LabResult[];
  measurements: Measurement[];
  control_points: ControlPoint[];
  suppliers: Supplier[];
  equipment: Equipment[];
}

export const AGENT_NAME = "Quality agent";

export function isDeviation(m: Measurement, cp: ControlPoint) {
  if (m.passed === false) return true;
  if (m.value === null) return false;
  return (
    (cp.limit_min !== null && m.value < cp.limit_min) || (cp.limit_max !== null && m.value > cp.limit_max)
  );
}

export function computeReport(d: ReportInput, r: MonthRange): ReportData {
  // Agent
  const findings = d.findings.filter((f) => inRange(f.created_at, r));
  const bySeverity: Record<Severity, number> = { critical: 0, warning: 0, info: 0 };
  for (const f of findings) bySeverity[f.severity]++;
  const byAgent = findings.filter((f) => f.status === "resolved" && f.handled_by === AGENT_NAME).length;
  const byPeople = findings.filter(
    (f) =>
      f.status === "accepted" || (f.status === "resolved" && f.handled_by && f.handled_by !== AGENT_NAME),
  ).length;
  const open = findings.filter((f) => f.status === "open").length;

  // Actions
  const opened = d.actions.filter((a) => inRange(a.created_at, r)).length;
  const closedRows = d.actions.filter((a) => a.status === "closed" && inRange(a.closed_at, r));
  const durations = closedRows.map((a) => Math.max(0, daysBetween(day(a.created_at)!, day(a.closed_at)!)));
  const avgDaysToClose = durations.length
    ? Math.round(durations.reduce((s, n) => s + n, 0) / durations.length)
    : null;
  const overdue = d.actions.filter((a) => {
    const created = day(a.created_at)!;
    const closed = day(a.closed_at);
    if (created > r.asOf || !a.due_date || a.due_date >= r.asOf) return false;
    if (a.status === "closed" && closed && closed <= r.asOf) return false;
    return true;
  });

  // Complaints
  const complaints = d.complaints.filter((c) => inRange(c.received_on, r));
  const counts = new Map<string, number>();
  for (const c of complaints) counts.set(c.category || "Other", (counts.get(c.category || "Other") ?? 0) + 1);
  const byCategory = [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      if (a.label === "Other") return 1;
      if (b.label === "Other") return -1;
      return b.count - a.count || a.label.localeCompare(b.label);
    });

  // Lab
  const lab = d.lab_results.filter((l) => inRange(l.sampled_on, r));
  const within = lab.filter((l) => l.status === "within_spec").length;
  const outOfSpec = lab.filter((l) => l.status === "out_of_spec");

  // HACCP
  const ms = d.measurements.filter((m) => inRange(m.measured_at, r));
  const recordDays = new Set(ms.map((m) => day(m.measured_at)));
  const points = d.control_points.filter((c) => c.active);
  const expected = points.reduce((s, c) => s + (c.frequency_per_day ?? 0) * recordDays.size, 0);
  const deviations = ms
    .map((m) => ({ measurement: m, point: points.find((c) => c.id === m.control_point_id) }))
    .filter(
      (x): x is { measurement: Measurement; point: ControlPoint } =>
        !!x.point && isDeviation(x.measurement, x.point),
    )
    .sort((a, b) => (a.measurement.measured_at < b.measurement.measured_at ? -1 : 1));
  const recorded = ms.filter((m) =>
    points.some((c) => c.id === m.control_point_id && c.frequency_per_day),
  ).length;

  // Suppliers and equipment, looking from the report date
  const horizon = new Date(Date.parse(r.asOf) + 60 * DAY).toISOString().slice(0, 10);
  const expiring = d.suppliers
    .filter((s) => s.status !== "blocked")
    .flatMap((s) =>
      s.certificates
        .filter((c) => c.valid_until >= r.asOf && c.valid_until <= horizon)
        .map((c) => ({ supplier: s, ...c })),
    )
    .sort((a, b) => (a.valid_until < b.valid_until ? -1 : 1));
  const expired = d.suppliers
    .filter((s) => s.status !== "blocked")
    .flatMap((s) => s.certificates.filter((c) => c.valid_until < r.asOf).map((c) => ({ supplier: s, ...c })))
    .sort((a, b) => (a.valid_until < b.valid_until ? -1 : 1));
  const eqOverdue = d.equipment
    .filter((e) => e.active && e.next_due_on && e.next_due_on < r.asOf)
    .sort((a, b) => (a.next_due_on! < b.next_due_on! ? -1 : 1));

  return {
    agent: { total: findings.length, bySeverity, byAgent, byPeople, open },
    actions: { opened, closed: closedRows.length, overdue, avgDaysToClose },
    complaints: {
      total: complaints.length,
      byCategory,
      foodSafety: complaints.filter((c) => c.food_safety).length,
    },
    lab: {
      evaluated: within + outOfSpec.length,
      within,
      pending: lab.filter((l) => l.status === "pending").length,
      outOfSpec,
    },
    haccp: { recorded, expected, days: recordDays.size, deviations },
    suppliers: { expiring, expired },
    equipment: { overdue: eqOverdue },
  };
}

/** "1 complaint", "3 complaints" */
export const plural = (n: number, one: string, many = `${one}s`) => trn(n, `{n} ${one}`, `{n} ${many}`);
