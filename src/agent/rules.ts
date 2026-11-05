// The quality agent's rulebook. Every rule is a pure function over a snapshot of the data:
// it returns candidate findings, each with its source and evidence. Rules never decide about
// product release, document approval or closing actions: those stay with people (see NEVER_AUTONOMOUS).
import type {
  Action,
  Autonomy,
  Complaint,
  ControlPoint,
  Delivery,
  DocumentRow,
  DocumentVersion,
  Equipment,
  Evidence,
  Hold,
  LabResult,
  LimitSet,
  Measurement,
  Person,
  Proposal,
  Severity,
  Supplier,
  Task,
} from "@/domain/types";
import { describeLimit, evaluateResults, parseLabValue } from "./lab";
import { format, parseISO } from "date-fns";

export interface Snapshot {
  today: string; // YYYY-MM-DD
  lab_results: LabResult[];
  limit_sets: LimitSet[];
  control_points: ControlPoint[];
  measurements: Measurement[];
  equipment: Equipment[];
  suppliers: Supplier[];
  deliveries: Delivery[];
  actions: Action[];
  complaints: Complaint[];
  holds: Hold[];
  documents: DocumentRow[];
  document_versions: DocumentVersion[];
  tasks: Task[];
  people: Person[];
}

/** What the agent does by itself when a rule runs at the "act" level. Always protective or administrative. */
export type Effect =
  | { kind: "create_hold"; fields: Partial<Hold> }
  | { kind: "create_task"; fields: Partial<Task> }
  | { kind: "create_action"; fields: Partial<Action> }
  | { kind: "send_message"; to: string; subject: string; body: string };

export interface Candidate {
  fingerprint: string;
  severity: Severity;
  title: string;
  detail: string;
  source_type: string;
  source_id: string | null;
  source_label: string;
  evidence: Evidence[];
  proposal?: Proposal;
  effect?: Effect;
  /** After acting, nothing is left for a person to do. */
  closeOnAct?: boolean;
}

export interface RuleDef {
  key: string;
  name: string;
  description: string;
  area:
    | "Lab"
    | "HACCP"
    | "Equipment"
    | "Suppliers"
    | "Goods in"
    | "Actions"
    | "Complaints"
    | "Holds"
    | "Documents";
  defaultAutonomy: Autonomy;
  allowed: Autonomy[];
  defaultParams: Record<string, number>;
  paramLabels?: Record<string, string>;
  run: (s: Snapshot, params: Record<string, number>) => Candidate[];
}

/** Decisions the agent may prepare but never take. Shown in the agent settings. */
export const NEVER_AUTONOMOUS = [
  "Release, reject or destroy held product",
  "Approve documents, specifications or the HACCP plan",
  "Verify and close corrective actions",
  "Change HACCP critical limits or specification limits",
];

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const fmt = (n: number) => n.toLocaleString("en", { maximumFractionDigits: 2 });
const personName = (s: Snapshot, id: string | null) =>
  s.people.find((p) => p.id === id)?.full_name ?? "Unassigned";
const plusDays = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
/** "3 Nov 2026" for dates in finding texts. */
const d = (iso: string | null | undefined) => (iso ? format(parseISO(iso), "d MMM yyyy") : "unknown");
/** Same as d(); used where a local variable is called d (a delivery). */
const fmtDate = (iso: string | null | undefined) => d(iso);
/** Local clock time of a timestamp. */
const clock = (iso: string) => format(new Date(iso), "HH:mm");
/** A hold already covers this batch or source, so the agent must not place another. */
const hasHold = (s: Snapshot, batch: string | null, sourceId?: string | null) =>
  s.holds.some(
    (h) =>
      (sourceId && h.source_id === sourceId) ||
      (batch && h.batch === batch && (h.status === "on_hold" || h.status === "under_review")),
  );

export const RULES: RuleDef[] = [
  {
    key: "lab_out_of_spec",
    name: "Lab results outside specification",
    description:
      "Checks every incoming lab result against its limit set and prepares a hold and a corrective action.",
    area: "Lab",
    defaultAutonomy: "prepare",
    allowed: ["signal", "prepare", "act"],
    defaultParams: {},
    run: (s) =>
      s.lab_results
        .filter((r) => (r.status === "pending" || r.status === "out_of_spec") && r.limit_set_id)
        .flatMap((r) => {
          const set = s.limit_sets.find((l) => l.id === r.limit_set_id);
          if (!set) return [];
          const failed = evaluateResults(r.results, set.parameters).filter((c) => c.verdict === "fail");
          if (!failed.length) return [];
          // Once the batch is on hold the finding has done its job.
          if (hasHold(s, r.batch, r.id)) return [];
          const evidence: Evidence[] = failed.map((c) => ({
            label: c.parameter,
            value: `${c.value} (limit ${c.limit ? describeLimit(c.limit) : "n/a"})`,
          }));
          const reason = `Lab result ${r.number} outside specification`;
          return [
            {
              fingerprint: `lab_out_of_spec:${r.id}`,
              severity: "critical" as const,
              title: `${r.product}${r.batch ? `, batch ${r.batch}` : ""}: ${failed.map((f) => f.parameter).join(", ")} above limit`,
              detail: `${r.number} from ${r.laboratory ?? "the laboratory"} does not meet "${set.name}". Hold the batch and investigate the cause before release.`,
              source_type: "lab_results",
              source_id: r.id,
              source_label: r.number,
              evidence,
              proposal: {
                kind: "hold",
                title: `Hold ${r.product} batch ${r.batch ?? "unknown"}`,
                fields: {
                  item: r.product,
                  batch: r.batch ?? "unknown",
                  item_kind: "finished",
                  reason: "Lab result out of specification",
                },
              },
              effect: r.batch
                ? {
                    kind: "create_hold",
                    fields: {
                      item: r.product,
                      batch: r.batch,
                      item_kind: "finished",
                      reason,
                      source_type: "lab_results",
                      source_id: r.id,
                      source_label: r.number,
                    },
                  }
                : undefined,
            },
          ];
        }),
  },
  {
    key: "lab_trend",
    name: "Rising lab trends",
    description:
      "Looks for a parameter that rises across the last three results of the same product and approaches its limit.",
    area: "Lab",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: { share_of_limit: 50 },
    paramLabels: { share_of_limit: "Flag when the latest value reaches this % of the limit" },
    run: (s, p) => {
      const out: Candidate[] = [];
      const byProduct = new Map<string, LabResult[]>();
      for (const r of s.lab_results)
        if (r.sample_type === "Finished product")
          byProduct.set(r.product, [...(byProduct.get(r.product) ?? []), r]);
      for (const [product, rows] of byProduct) {
        const last = [...rows].sort((a, b) => (a.sampled_on < b.sampled_on ? -1 : 1)).slice(-3);
        if (last.length < 3) continue;
        const set = s.limit_sets.find((l) => l.id === last[2].limit_set_id);
        for (const limit of set?.parameters ?? []) {
          if (limit.max === null) continue;
          const values = last.map((r) => {
            const v = r.results.find((x) => x.parameter === limit.parameter);
            const parsed = v ? parseLabValue(v.value) : null;
            return parsed?.kind === "number" && parsed.qualifier === "=" ? parsed.value : null;
          });
          if (values.some((v) => v === null)) continue;
          const [a, b, c] = values as number[];
          if (a < b && b < c && c >= (limit.max * p.share_of_limit) / 100 && c <= limit.max) {
            out.push({
              fingerprint: `lab_trend:${product}:${limit.parameter}:${last[2].id}`,
              severity: "info",
              title: `${product}: ${limit.parameter} rising over the last three samples`,
              detail: `Still within the limit of ${fmt(limit.max)} ${limit.unit}, but each result is higher than the one before. Consider extra sampling or a check of shelf-life conditions.`,
              source_type: "lab_results",
              source_id: last[2].id,
              source_label: last[2].number,
              evidence: last.map((r, i) => ({
                label: `${r.number}, ${r.sampled_on}`,
                value: `${fmt(values[i]!)} ${limit.unit}`,
              })),
            });
          }
        }
      }
      return out;
    },
  },
  {
    key: "ccp_deviation",
    name: "CCP and OPRP deviations",
    description: "Checks every monitoring record against its critical limit and places the batch on hold.",
    area: "HACCP",
    defaultAutonomy: "act",
    allowed: ["signal", "prepare", "act"],
    defaultParams: {},
    run: (s) =>
      s.measurements.flatMap((m) => {
        const cp = s.control_points.find((c) => c.id === m.control_point_id);
        if (!cp || !cp.active) return [];
        const low = m.value !== null && cp.limit_min !== null && m.value < cp.limit_min;
        const high = m.value !== null && cp.limit_max !== null && m.value > cp.limit_max;
        const failed = m.passed === false || low || high;
        if (!failed) return [];
        if (hasHold(s, m.batch)) return [];
        const limitText =
          cp.limit_min !== null
            ? `≥ ${cp.limit_min} ${cp.unit}`
            : cp.limit_max !== null
              ? `≤ ${cp.limit_max} ${cp.unit}`
              : "pass";
        return [
          {
            fingerprint: `ccp_deviation:${m.id}`,
            severity: cp.type === "CCP" ? ("critical" as const) : ("warning" as const),
            title: `${cp.code} ${cp.name}: batch ${m.batch} outside the critical limit`,
            detail: `Measured ${m.value ?? "fail"} ${m.value !== null ? (cp.unit ?? "") : ""} on ${d(m.measured_at.slice(0, 10))} at ${clock(m.measured_at)} (limit ${limitText}). Corrective action: ${cp.corrective_action}.`,
            source_type: "control_points",
            source_id: cp.id,
            source_label: cp.code,
            evidence: [
              { label: "Measured", value: m.value !== null ? `${m.value} ${cp.unit ?? ""}` : "fail" },
              { label: "Critical limit", value: limitText },
              { label: "Recorded by", value: m.measured_by },
              { label: "Product", value: m.product ?? "n/a" },
            ],
            proposal: {
              kind: "hold",
              title: `Hold batch ${m.batch}`,
              fields: {
                batch: m.batch,
                item: m.product ?? "Unknown product",
                item_kind: "finished",
                reason: `${cp.code} deviation`,
              },
            },
            effect: {
              kind: "create_hold",
              fields: {
                item: m.product ?? "Unknown product",
                batch: m.batch,
                item_kind: "finished",
                reason: `${cp.code} deviation`,
                source_type: "control_points",
                source_id: cp.id,
                source_label: cp.code,
              },
            },
          },
        ];
      }),
  },
  {
    key: "ccp_missing_records",
    name: "Missing monitoring records",
    description: "Compares yesterday's number of monitoring records with the required frequency.",
    area: "HACCP",
    defaultAutonomy: "signal",
    allowed: ["signal", "prepare"],
    defaultParams: {},
    run: (s) => {
      const yesterday = plusDays(s.today, -1);
      return s.control_points
        .filter((cp) => cp.active && cp.frequency_per_day)
        .flatMap((cp) => {
          const count = s.measurements.filter(
            (m) => m.control_point_id === cp.id && m.measured_at.slice(0, 10) === yesterday,
          ).length;
          if (count >= (cp.frequency_per_day ?? 0)) return [];
          return [
            {
              fingerprint: `ccp_missing:${cp.id}:${yesterday}`,
              severity: cp.type === "CCP" ? ("warning" as const) : ("info" as const),
              title: `${cp.code} ${cp.name}: ${count} of ${cp.frequency_per_day} records yesterday`,
              detail: `The monitoring plan requires ${cp.frequency_per_day} checks per production day. Confirm whether production ran all day, or whether checks were missed.`,
              source_type: "control_points",
              source_id: cp.id,
              source_label: cp.code,
              evidence: [
                { label: "Date", value: yesterday },
                { label: "Recorded", value: String(count) },
                { label: "Required", value: String(cp.frequency_per_day) },
              ],
            },
          ];
        });
    },
  },
  {
    key: "calibration_due",
    name: "Calibration due",
    description: "Watches calibration dates and schedules the calibration as a task.",
    area: "Equipment",
    defaultAutonomy: "act",
    allowed: ["signal", "act"],
    defaultParams: { days_ahead: 30 },
    paramLabels: { days_ahead: "Plan calibration this many days ahead" },
    run: (s, p) =>
      s.equipment
        .filter((e) => e.active && e.next_due_on)
        .flatMap((e) => {
          const days = daysBetween(s.today, e.next_due_on!);
          if (days > p.days_ahead) return [];
          const overdue = days < 0;
          return [
            {
              fingerprint: `calibration:${e.id}:${e.next_due_on}`,
              severity: overdue ? ("warning" as const) : ("info" as const),
              title: overdue
                ? `${e.code} ${e.name}: calibration ${-days} days overdue`
                : `${e.code} ${e.name}: calibration due in ${days} days`,
              detail: overdue
                ? "Measurements with this instrument may not be reliable. Calibrate it or take it out of use."
                : "Plan the calibration so the instrument stays within its interval.",
              source_type: "equipment",
              source_id: e.id,
              source_label: e.code,
              evidence: [
                { label: "Last calibrated", value: e.last_calibrated_on ?? "never" },
                { label: "Due", value: e.next_due_on! },
                { label: "Tolerance", value: e.tolerance ?? "n/a" },
              ],
              effect: {
                kind: "create_task",
                fields: {
                  title: `Calibrate ${e.code} ${e.name}`,
                  kind: "Calibration",
                  due_date: overdue ? s.today : e.next_due_on!,
                },
              },
              closeOnAct: !overdue,
            },
          ];
        }),
  },
  {
    key: "supplier_certificates",
    name: "Supplier certificates",
    description: "Checks certificate validity and asks the supplier for a renewed certificate.",
    area: "Suppliers",
    defaultAutonomy: "prepare",
    allowed: ["signal", "prepare", "act"],
    defaultParams: { days_ahead: 45 },
    paramLabels: { days_ahead: "Warn this many days before expiry" },
    run: (s, p) =>
      s.suppliers
        .filter((sup) => sup.status !== "blocked")
        .flatMap((sup) =>
          sup.certificates.flatMap((c) => {
            const days = daysBetween(s.today, c.valid_until);
            if (days > p.days_ahead) return [];
            const expired = days < 0;
            const body = `Dear ${sup.name},\n\nOur records show your ${c.scheme} certificate ${expired ? "expired" : "expires"} on ${d(c.valid_until)}. Please send the renewed certificate at your earliest convenience.\n\nKind regards,\nQuality department`;
            return [
              {
                fingerprint: `supplier_cert:${sup.id}:${c.scheme}:${c.valid_until}`,
                severity: expired ? ("critical" as const) : ("warning" as const),
                title: expired
                  ? `${sup.name}: ${c.scheme} expired ${-days} days ago`
                  : `${sup.name}: ${c.scheme} expires in ${days} days`,
                detail: expired
                  ? `Deliveries from this ${sup.risk}-risk supplier are not covered by a valid certificate. Request the renewal and decide on the supplier's status.`
                  : "Request the renewed certificate before it expires.",
                source_type: "suppliers",
                source_id: sup.id,
                source_label: sup.name,
                evidence: [
                  { label: "Scheme", value: c.scheme },
                  { label: "Valid until", value: c.valid_until },
                  { label: "Status", value: sup.status },
                ],
                proposal: {
                  kind: "message",
                  title: `Request renewed ${c.scheme} certificate`,
                  fields: { to: sup.contact_email, body },
                },
                effect: {
                  kind: "send_message",
                  to: sup.contact_email ?? "",
                  subject: `Renewed ${c.scheme} certificate`,
                  body,
                },
                closeOnAct: !expired,
              },
            ];
          }),
        ),
  },
  {
    key: "supplier_review_due",
    name: "Supplier reviews",
    description: "Schedules the periodic supplier review when it falls due.",
    area: "Suppliers",
    defaultAutonomy: "act",
    allowed: ["signal", "act"],
    defaultParams: { days_ahead: 14 },
    paramLabels: { days_ahead: "Schedule this many days ahead" },
    run: (s, p) =>
      s.suppliers
        .filter((sup) => sup.status !== "blocked" && sup.next_review_on)
        .flatMap((sup) => {
          const days = daysBetween(s.today, sup.next_review_on!);
          if (days > p.days_ahead) return [];
          return [
            {
              fingerprint: `supplier_review:${sup.id}:${sup.next_review_on}`,
              severity: days < 0 ? ("warning" as const) : ("info" as const),
              title:
                days < 0
                  ? `${sup.name}: review ${-days} days overdue`
                  : `${sup.name}: review due in ${days} days`,
              detail: `Last assessed on ${sup.last_assessed_on ? d(sup.last_assessed_on) : "never"} with a score of ${sup.score ?? "n/a"} of 40.`,
              source_type: "suppliers",
              source_id: sup.id,
              source_label: sup.name,
              evidence: [
                { label: "Next review", value: sup.next_review_on! },
                { label: "Risk", value: sup.risk },
              ],
              effect: {
                kind: "create_task",
                fields: {
                  title: `Supplier review: ${sup.name}`,
                  kind: "Supplier review",
                  due_date: days < 0 ? s.today : sup.next_review_on!,
                },
              },
              closeOnAct: true,
            },
          ];
        }),
  },
  {
    key: "goods_in_supplier",
    name: "Goods in from unapproved suppliers",
    description: "Checks each delivery against the supplier's status and certificates.",
    area: "Goods in",
    defaultAutonomy: "prepare",
    allowed: ["signal", "prepare", "act"],
    defaultParams: { days_back: 7 },
    paramLabels: { days_back: "Check deliveries from the last N days" },
    run: (s, p) =>
      s.deliveries
        .filter((d) => d.status === "accepted" && daysBetween(d.received_on, s.today) <= p.days_back)
        .flatMap((d) => {
          const sup = s.suppliers.find((x) => x.id === d.supplier_id);
          if (!sup) return [];
          const expired = sup.certificates.filter((c) => c.valid_until < d.received_on);
          const problems: string[] = [];
          if (sup.status !== "approved") problems.push(`supplier status is ${sup.status}`);
          if (expired.length) problems.push(`${expired.map((c) => c.scheme).join(", ")} expired`);
          if (!problems.length) return [];
          if (hasHold(s, d.batch, d.id)) return [];
          return [
            {
              fingerprint: `goods_in_supplier:${d.id}`,
              severity: "critical" as const,
              title: `${d.material} batch ${d.batch} accepted while ${problems.join(" and ")}`,
              detail: `Delivery ${d.number} from ${sup.name} was accepted on ${fmtDate(d.received_on)}. Hold the material until its suitability is confirmed.`,
              source_type: "deliveries",
              source_id: d.id,
              source_label: d.number,
              evidence: [
                { label: "Supplier", value: `${sup.name} (${sup.status})` },
                { label: "Risk", value: sup.risk },
                ...expired.map((c) => ({ label: c.scheme, value: `expired ${fmtDate(c.valid_until)}` })),
              ],
              proposal: {
                kind: "hold",
                title: `Hold ${d.material} batch ${d.batch}`,
                fields: {
                  item: d.material,
                  batch: d.batch,
                  item_kind: "raw_material",
                  quantity: d.quantity,
                  unit: d.unit,
                  reason: "Supplier non-conformity",
                },
              },
              effect: {
                kind: "create_hold",
                fields: {
                  item: d.material,
                  batch: d.batch,
                  item_kind: "raw_material",
                  quantity: d.quantity,
                  unit: d.unit,
                  reason: "Supplier non-conformity",
                  source_type: "deliveries",
                  source_id: d.id,
                  source_label: d.number,
                },
              },
            },
          ];
        }),
  },
  {
    key: "goods_in_certificate",
    name: "Missing certificates of analysis",
    description:
      "Flags deliveries received without a certificate of analysis and drafts the request to the supplier.",
    area: "Goods in",
    defaultAutonomy: "prepare",
    allowed: ["signal", "prepare", "act"],
    defaultParams: { days_back: 7 },
    paramLabels: { days_back: "Check deliveries from the last N days" },
    run: (s, p) =>
      s.deliveries
        .filter((d) => !d.certificate_received && daysBetween(d.received_on, s.today) <= p.days_back)
        .flatMap((d) => {
          const sup = s.suppliers.find((x) => x.id === d.supplier_id);
          const body = `Dear ${sup?.name ?? "supplier"},\n\nWe received ${d.material}, batch ${d.batch}, on ${fmtDate(d.received_on)} without a certificate of analysis. Please send it so we can release the material.\n\nKind regards,\nQuality department`;
          return [
            {
              fingerprint: `goods_in_coa:${d.id}`,
              severity: "warning" as const,
              title: `${d.material} batch ${d.batch}: no certificate of analysis`,
              detail: `Delivery ${d.number} from ${sup?.name ?? "unknown supplier"}. Request the certificate before the material is used.`,
              source_type: "deliveries",
              source_id: d.id,
              source_label: d.number,
              evidence: [
                { label: "Received", value: d.received_on },
                { label: "Received by", value: d.received_by ?? "n/a" },
              ],
              proposal: {
                kind: "message",
                title: "Request certificate of analysis",
                fields: { to: sup?.contact_email, body },
              },
              effect: {
                kind: "send_message",
                to: sup?.contact_email ?? "",
                subject: `Certificate of analysis ${d.batch}`,
                body,
              },
              closeOnAct: true,
            },
          ];
        }),
  },
  {
    key: "actions_overdue",
    name: "Overdue actions",
    description: "Reminds action owners when a corrective action passes its due date.",
    area: "Actions",
    defaultAutonomy: "act",
    allowed: ["signal", "act"],
    defaultParams: {},
    run: (s) =>
      s.actions
        .filter((a) => (a.status === "open" || a.status === "draft") && a.due_date && a.due_date < s.today)
        .map((a) => {
          const owner = s.people.find((p) => p.id === a.owner_id);
          const days = daysBetween(a.due_date!, s.today);
          return {
            fingerprint: `action_overdue:${a.id}:${a.due_date}`,
            severity: a.food_safety ? ("warning" as const) : ("info" as const),
            title: `${a.number} is ${days} days overdue`,
            detail: `"${a.title}", owned by ${personName(s, a.owner_id)}.${a.food_safety ? " This action relates to food safety." : ""}`,
            source_type: "actions",
            source_id: a.id,
            source_label: a.number,
            evidence: [
              { label: "Due", value: a.due_date! },
              { label: "Owner", value: personName(s, a.owner_id) },
            ],
            effect: {
              kind: "send_message" as const,
              to: owner?.email ?? "",
              subject: `Reminder: ${a.number} is overdue`,
              body: `Hi ${owner?.full_name.split(" ")[0] ?? "there"},\n\n${a.number} "${a.title}" was due on ${d(a.due_date)}. Please update it or agree a new date with quality.`,
            },
            closeOnAct: !a.food_safety,
          };
        }),
  },
  {
    key: "complaint_cluster",
    name: "Complaint patterns",
    description:
      "Spots repeated complaints about the same product and category, and prepares an investigation.",
    area: "Complaints",
    defaultAutonomy: "prepare",
    allowed: ["signal", "prepare", "act"],
    defaultParams: { days: 30, count: 2 },
    paramLabels: { days: "Window in days", count: "Number of complaints" },
    run: (s, p) => {
      const recent = s.complaints.filter((c) => daysBetween(c.received_on, s.today) <= p.days);
      const groups = new Map<string, Complaint[]>();
      for (const c of recent)
        groups.set(`${c.product}|${c.category}`, [...(groups.get(`${c.product}|${c.category}`) ?? []), c]);
      return [...groups.values()]
        .filter((g) => g.length >= p.count)
        .map((g) => {
          const ids = g
            .map((c) => c.id)
            .sort()
            .join(",");
          return {
            fingerprint: `complaint_cluster:${ids}`,
            severity: g.some((c) => c.food_safety) ? ("warning" as const) : ("info" as const),
            title: `${g.length} ${g[0].category.toLowerCase()} complaints about ${g[0].product} in ${p.days} days`,
            detail:
              "Separate complaints may share one cause. Investigate them together, including the batches and production dates.",
            source_type: "complaints",
            source_id: g[0].id,
            source_label: g.map((c) => c.number).join(", "),
            evidence: g.map((c) => ({
              label: c.number,
              value: `${c.received_on}, batch ${c.batch ?? "n/a"}`,
            })),
            proposal: {
              kind: "action",
              title: `Joint investigation: ${g[0].category.toLowerCase()} in ${g[0].product}`,
              fields: { food_safety: g.some((c) => c.food_safety) },
            },
            effect: {
              kind: "create_action" as const,
              fields: {
                title: `Joint investigation: ${g[0].category.toLowerCase()} in ${g[0].product}`,
                description: `Complaints ${g.map((c) => c.number).join(", ")} share product and category.`,
                source_type: "complaints",
                source_id: g[0].id,
                source_label: g.map((c) => c.number).join(", "),
                food_safety: g.some((c) => c.food_safety),
                due_date: plusDays(s.today, 7),
                status: "draft",
              },
            },
          };
        });
    },
  },
  {
    key: "holds_open",
    name: "Long-standing holds",
    description: "Flags product that has been on hold for too long without a decision.",
    area: "Holds",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: { days: 14 },
    paramLabels: { days: "Flag after this many days" },
    run: (s, p) =>
      s.holds
        .filter(
          (h) =>
            (h.status === "on_hold" || h.status === "under_review") &&
            daysBetween(h.created_at.slice(0, 10), s.today) >= p.days,
        )
        .map((h) => ({
          fingerprint: `hold_open:${h.id}`,
          severity: "warning" as const,
          title: `${h.number} on hold for ${daysBetween(h.created_at.slice(0, 10), s.today)} days`,
          detail: `${h.item}, batch ${h.batch} (${h.reason}). Decide on release, rework or disposal; stock on hold ties up space and may pass its shelf life.`,
          source_type: "holds",
          source_id: h.id,
          source_label: h.number,
          evidence: [
            { label: "Quantity", value: h.quantity ? `${fmt(h.quantity)} ${h.unit ?? ""}` : "n/a" },
            { label: "Location", value: h.location ?? "n/a" },
          ],
        })),
  },
  {
    key: "document_review",
    name: "Document reviews",
    description: "Schedules document reviews before their review date and flags those past due.",
    area: "Documents",
    defaultAutonomy: "act",
    allowed: ["signal", "act"],
    defaultParams: { days_ahead: 30 },
    paramLabels: { days_ahead: "Schedule this many days ahead" },
    run: (s, p) =>
      s.documents
        .filter((d) => d.review_due_on && daysBetween(s.today, d.review_due_on) <= p.days_ahead)
        .map((d) => {
          const days = daysBetween(s.today, d.review_due_on!);
          return {
            fingerprint: `document_review:${d.id}:${d.review_due_on}`,
            severity: days < 0 ? ("warning" as const) : ("info" as const),
            title:
              days < 0
                ? `${d.code} ${d.title}: review ${-days} days overdue`
                : `${d.code} ${d.title}: review due in ${days} days`,
            detail: `Owner: ${personName(s, d.owner_id)}. Current version ${d.current_version ?? "none"}.`,
            source_type: "documents",
            source_id: d.id,
            source_label: d.code,
            evidence: [{ label: "Review date", value: d.review_due_on! }],
            effect: {
              kind: "create_task" as const,
              fields: {
                title: `Review ${d.code} ${d.title}`,
                kind: "Document review",
                due_date: days < 0 ? s.today : d.review_due_on!,
                assignee_id: d.owner_id,
              },
            },
            closeOnAct: days >= 0,
          };
        }),
  },
  {
    key: "documents_awaiting_approval",
    name: "Documents awaiting approval",
    description: "Reminds approvers of document versions waiting for a second pair of eyes.",
    area: "Documents",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: {},
    run: (s) =>
      s.document_versions
        .filter((v) => v.status === "in_review")
        .map((v) => {
          const d = s.documents.find((x) => x.id === v.document_id);
          return {
            fingerprint: `doc_approval:${v.id}`,
            severity: "info" as const,
            title: `${d?.code ?? "Document"} version ${v.version} waits for approval`,
            detail: `Submitted by ${v.submitted_by ?? "unknown"}: ${v.change_reason}. Approval needs someone other than the author.`,
            source_type: "documents",
            source_id: d?.id ?? null,
            source_label: d?.code ?? "",
            evidence: [{ label: "Submitted", value: v.submitted_at?.slice(0, 10) ?? "n/a" }],
          };
        }),
  },
];

export function ruleByKey(key: string) {
  return RULES.find((r) => r.key === key);
}

export const AUTONOMY_LABELS: Record<Autonomy, { name: string; text: string }> = {
  signal: { name: "Signal", text: "Raises a finding with its evidence. A person decides what happens next." },
  prepare: {
    name: "Prepare",
    text: "Raises the finding and prepares the record or message, ready for one-tap confirmation.",
  },
  act: {
    name: "Act",
    text: "Carries out the protective or administrative step itself and records what it did.",
  },
};

export type { Task };
