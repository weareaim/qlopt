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
  MachineValidation,
  Position,
  ProductGroup,
  ListeriaAnswer,
  SupplierArticle,
  SupplierProductGroup,
  SupplierDocument,
  SupplierDocumentType,
  Measurement,
  Person,
  Proposal,
  Severity,
  Supplier,
  Task,
} from "@/domain/types";
import { describeLimit, evaluateResults, parseLabValue } from "./lab";
import { format, parseISO } from "date-fns";
import { dateLocale, num, type Locale } from "@/lib/i18n";
import { T, agentLocale, setAgentLocale } from "./locale";
import { classOf, progressOf } from "@/domain/machine-validation";
import { buildDossier } from "@/domain/supplier-dossier";
import { studyArticles } from "@/domain/listeria";
import { auditValidityYears, GROUP_STATES, groupStatus } from "@/domain/supplier-assurance";

export { T, setAgentLocale };

export interface Snapshot {
  today: string; // YYYY-MM-DD
  /** Language the agent writes findings in (the organisation's). */
  locale?: Locale;
  lab_results: LabResult[];
  limit_sets: LimitSet[];
  control_points: ControlPoint[];
  measurements: Measurement[];
  equipment: Equipment[];
  /** Optional: older callers (tests, demo) may leave it out. */
  machine_validations?: MachineValidation[];
  supplier_documents?: SupplierDocument[];
  supplier_document_types?: SupplierDocumentType[];
  supplier_articles?: SupplierArticle[];
  listeria_answers?: ListeriaAnswer[];
  supplier_product_groups?: SupplierProductGroup[];
  product_groups?: ProductGroup[];
  positions?: Position[];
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
const fmt = (n: number) => num(n, 2, agentLocale());
const personName = (s: Snapshot, id: string | null) =>
  s.people.find((p) => p.id === id)?.full_name ?? T("Unassigned");
const plusDays = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
/** "3 Nov 2026" for dates in finding texts. */
const d = (iso: string | null | undefined) =>
  iso ? format(parseISO(iso), "d MMM yyyy", { locale: dateLocale(agentLocale()) }) : T("unknown");
/** Same as d(); used where a local variable is called d (a delivery). */
export const fmtDate = (iso: string | null | undefined) => d(iso);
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
      "Compares every incoming lab result with its limit set and prepares a hold and a corrective action.",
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
            value: T("{value} (limit {v1})", {
              value: c.value,
              v1: c.limit ? describeLimit(c.limit) : T("n/a"),
            }),
          }));
          const reason = T("Lab result {number} outside specification", { number: r.number });
          return [
            {
              fingerprint: `lab_out_of_spec:${r.id}`,
              severity: "critical" as const,
              title: T("{product}{v1}: {v2} above limit", {
                product: r.product,
                v1: r.batch ? T(", batch {batch}", { batch: r.batch }) : "",
                v2: failed.map((f) => f.parameter).join(", "),
              }),
              detail: T(
                '{number} from {v1} does not meet "{name}". Hold the batch and investigate the cause before release.',
                { number: r.number, v1: r.laboratory ?? T("the laboratory"), name: set.name },
              ),
              source_type: "lab_results",
              source_id: r.id,
              source_label: r.number,
              evidence,
              proposal: {
                kind: "hold",
                title: T("Hold {product} batch {v1}", { product: r.product, v1: r.batch ?? T("unknown") }),
                fields: {
                  item: r.product,
                  batch: r.batch ?? T("unknown"),
                  item_kind: "finished",
                  reason: T("Lab result out of specification"),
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
              title: T("{product}: {parameter} rising over the last three samples", {
                product,
                parameter: limit.parameter,
              }),
              detail: T(
                "Still within the limit of {max} {unit}, but each result is higher than the one before. Consider extra sampling or a check of shelf-life conditions.",
                { max: fmt(limit.max), unit: limit.unit },
              ),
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
    description: "Compares every monitoring record with its critical limit and places the batch on hold.",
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
            title: T("{code} {name}: batch {batch} outside the critical limit", {
              code: cp.code,
              name: cp.name,
              batch: m.batch,
            }),
            detail: T(
              "Measured {v0} {v1} on {measured_at} at {measured_at2} (limit {limitText}). Corrective action: {corrective_action}.",
              {
                v0: m.value ?? T("fail"),
                v1: m.value !== null ? (cp.unit ?? "") : "",
                measured_at: d(m.measured_at.slice(0, 10)),
                measured_at2: clock(m.measured_at),
                limitText,
                corrective_action: cp.corrective_action,
              },
            ),
            source_type: "control_points",
            source_id: cp.id,
            source_label: cp.code,
            evidence: [
              { label: T("Measured"), value: m.value !== null ? `${m.value} ${cp.unit ?? ""}` : T("fail") },
              { label: T("Critical limit"), value: limitText },
              { label: T("Recorded by"), value: m.measured_by },
              { label: T("Product"), value: m.product ?? T("n/a") },
            ],
            proposal: {
              kind: "hold",
              title: T("Hold batch {batch}", { batch: m.batch }),
              fields: {
                batch: m.batch,
                item: m.product ?? T("Unknown product"),
                item_kind: "finished",
                reason: T("{code} deviation", { code: cp.code }),
              },
            },
            effect: {
              kind: "create_hold",
              fields: {
                item: m.product ?? T("Unknown product"),
                batch: m.batch,
                item_kind: "finished",
                reason: T("{code} deviation", { code: cp.code }),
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
              title: T("{code} {name}: {count} of {frequency_per_day} records yesterday", {
                code: cp.code,
                name: cp.name,
                count,
                frequency_per_day: cp.frequency_per_day,
              }),
              detail: T(
                "The monitoring plan requires {frequency_per_day} checks per production day. Confirm whether production ran all day, or whether checks were missed.",
                { frequency_per_day: cp.frequency_per_day },
              ),
              source_type: "control_points",
              source_id: cp.id,
              source_label: cp.code,
              evidence: [
                { label: T("Date"), value: yesterday },
                { label: T("Recorded"), value: String(count) },
                { label: T("Required"), value: String(cp.frequency_per_day) },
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
                ? T("{code} {name}: calibration {v2} days overdue", { code: e.code, name: e.name, v2: -days })
                : T("{code} {name}: calibration due in {days} days", { code: e.code, name: e.name, days }),
              detail: overdue
                ? T(
                    "Measurements with this instrument may not be reliable. Calibrate it or take it out of use.",
                  )
                : T("Plan the calibration so the instrument stays within its interval."),
              source_type: "equipment",
              source_id: e.id,
              source_label: e.code,
              evidence: [
                { label: T("Last calibrated"), value: e.last_calibrated_on ?? T("never") },
                { label: T("Due"), value: e.next_due_on! },
                { label: T("Tolerance"), value: e.tolerance ?? T("n/a") },
              ],
              effect: {
                kind: "create_task",
                fields: {
                  title: T("Calibrate {code} {name}", { code: e.code, name: e.name }),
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
    key: "machine_validation_open",
    name: "Machine validation without decision",
    description: "Signals machine validations that stay open without a release decision.",
    area: "Equipment",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: { days: 30 },
    paramLabels: { days: "Signal after this many days without a decision" },
    run: (s, p) =>
      (s.machine_validations ?? [])
        .filter((v) => v.status === "open" && daysBetween(v.created_at.slice(0, 10), s.today) >= p.days)
        .map((v) => {
          const cls = classOf(v.template, v.decision);
          const prog = progressOf(v.template, v.checks, cls);
          const open = s.actions.filter(
            (a) => a.source_type === "machine_validations" && a.source_id === v.id && a.status !== "closed",
          ).length;
          const days = daysBetween(v.created_at.slice(0, 10), s.today);
          return {
            fingerprint: `machine_validation_open:${v.id}`,
            severity: "warning" as const,
            title: T("{number} {title}: open for {days} days without a decision", {
              number: v.number,
              title: v.title,
              days,
            }),
            detail: T(
              "A machine in use without a release decision is not demonstrably safe. Finish the checks and sign-offs, or record that it is not released.",
            ),
            source_type: "machine_validations",
            source_id: v.id,
            source_label: v.number,
            evidence: [
              { label: T("Risk class"), value: cls ?? T("not determined") },
              { label: T("Checks answered"), value: `${prog.answered}/${prog.total}` },
              { label: T("Open actions"), value: String(open) },
            ],
          };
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
            const body = T(
              "Dear {name},\n\nOur records show your {scheme} certificate {v2} on {valid_until}. Please send the renewed certificate at your earliest convenience.\n\nKind regards,\nQuality department",
              {
                name: sup.name,
                scheme: c.scheme,
                v2: expired ? T("expired") : T("expires"),
                valid_until: d(c.valid_until),
              },
            );
            return [
              {
                fingerprint: `supplier_cert:${sup.id}:${c.scheme}:${c.valid_until}`,
                severity: expired ? ("critical" as const) : ("warning" as const),
                title: expired
                  ? T("{name}: {scheme} expired {v2} days ago", {
                      name: sup.name,
                      scheme: c.scheme,
                      v2: -days,
                    })
                  : T("{name}: {scheme} expires in {days} days", { name: sup.name, scheme: c.scheme, days }),
                detail: expired
                  ? T(
                      "Deliveries from this {risk}-risk supplier are not covered by a valid certificate. Request the renewal and decide on the supplier's status.",
                      { risk: T(sup.risk) },
                    )
                  : T("Request the renewed certificate before it expires."),
                source_type: "suppliers",
                source_id: sup.id,
                source_label: sup.name,
                evidence: [
                  { label: T("Scheme"), value: c.scheme },
                  { label: T("Valid until"), value: d(c.valid_until) },
                  { label: T("Status"), value: T(sup.status) },
                ],
                proposal: {
                  kind: "message",
                  title: T("Request renewed {scheme} certificate", { scheme: c.scheme }),
                  fields: { to: sup.contact_email, body },
                },
                effect: {
                  kind: "send_message",
                  to: sup.contact_email ?? "",
                  subject: T("Renewed {scheme} certificate", { scheme: c.scheme }),
                  body,
                },
                closeOnAct: !expired,
              },
            ];
          }),
        ),
  },
  {
    key: "supplier_documents",
    name: "Supplier documents",
    description:
      "Checks each supplier's dossier for missing, expired, expiring or rejected documents and plans the request.",
    area: "Suppliers",
    defaultAutonomy: "act",
    allowed: ["signal", "act"],
    defaultParams: {},
    run: (s) =>
      s.suppliers
        .filter((sup) => sup.status !== "blocked" && !sup.inactive && sup.supplier_types?.length)
        .flatMap((sup) => {
          const dossier = buildDossier(
            sup,
            s.supplier_document_types ?? [],
            s.supplier_articles ?? [],
            s.supplier_documents ?? [],
            s.today,
            studyArticles(s.supplier_articles ?? [], s.listeria_answers ?? []),
          );
          // Certificates have their own rule (supplier_certificates).
          const open = dossier.tasks.filter((t) => !t.type.is_certificate);
          if (!open.length) return [];
          const urgent = open.some((t) => t.state !== "expiring");
          const names = open.map(
            (t) => `${T(t.type.name)}${t.article ? ` (${t.article.article_number})` : ""}`,
          );
          return [
            {
              fingerprint: `supplier_documents:${sup.id}:${open
                .map((t) => `${t.type.key}.${t.article?.id ?? ""}.${t.state}`)
                .sort()
                .join(",")}`,
              severity: urgent ? ("warning" as const) : ("info" as const),
              title:
                open.length === 1
                  ? T("{name}: 1 document to request", { name: sup.name })
                  : T("{name}: {n} documents to request", { name: sup.name, n: open.length }),
              detail: urgent
                ? T("Required documents are missing, expired or rejected. Request them from the supplier.")
                : T("Documents expire within three months. Request the new versions in time."),
              source_type: "suppliers",
              source_id: sup.id,
              source_label: sup.name,
              evidence: open.slice(0, 6).map((t) => ({
                label: T(t.type.name),
                value:
                  t.state === "missing"
                    ? T("missing")
                    : t.state === "expired"
                      ? T("expired")
                      : t.state === "rejected"
                        ? T("rejected")
                        : T("expires {date}", { date: d(t.latest?.valid_until) }),
              })),
              effect: {
                kind: "create_task",
                fields: {
                  title: T("Request documents from {name}: {list}", {
                    name: sup.name,
                    list: names.join(", "),
                  }),
                  kind: "Supplier review",
                  due_date: plusDays(s.today, urgent ? 7 : 30),
                },
              },
            },
          ];
        }),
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
                  ? T("{name}: review {v1} days overdue", { name: sup.name, v1: -days })
                  : T("{name}: review due in {days} days", { name: sup.name, days }),
              detail: T("Last assessed on {v0} with a score of {v1} of 40.", {
                v0: sup.last_assessed_on ? d(sup.last_assessed_on) : T("never"),
                v1: sup.score ?? T("n/a"),
              }),
              source_type: "suppliers",
              source_id: sup.id,
              source_label: sup.name,
              evidence: [
                { label: T("Next review"), value: sup.next_review_on! },
                { label: T("Risk"), value: T(sup.risk) },
              ],
              effect: {
                kind: "create_task",
                fields: {
                  title: T("Supplier review: {name}", { name: sup.name }),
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
    key: "supplier_group_assurance",
    name: "Assurance per product group",
    description:
      "Signals product groups a supplier may not deliver yet: no or a rejected audit, an approval that expires, a missing analysis frequency or Listeria outcome.",
    area: "Suppliers",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: { days_ahead: 60 },
    paramLabels: { days_ahead: "Signal an expiring approval this many days ahead" },
    run: (s, p) => {
      const years = auditValidityYears(s.positions ?? []);
      return (s.supplier_product_groups ?? []).flatMap((l) => {
        const sup = s.suppliers.find((x) => x.id === l.supplier_id);
        if (!sup || sup.inactive || sup.status === "blocked") return [];
        const g = (s.product_groups ?? []).find((x) => x.id === l.product_group_id);
        const st = groupStatus(
          l,
          (s.supplier_articles ?? []).filter((a) => a.supplier_id === sup.id),
          years,
          s.today,
        );
        const expiring =
          st.approvedUntil !== null && st.ok && daysBetween(s.today, st.approvedUntil) <= p.days_ahead;
        if (st.ok && !expiring) return [];
        const group = g ? `${g.code} ${g.name}` : T("product group");
        return [
          {
            fingerprint: `supplier_group:${l.id}:${st.state}:${st.approvedUntil ?? ""}:${st.todo.length}`,
            severity:
              st.state === "expired" || st.state === "rejected" ? ("warning" as const) : ("info" as const),
            title: st.ok
              ? T("{name}, {group}: approval ends on {date}", {
                  name: sup.name,
                  group,
                  date: d(st.approvedUntil),
                })
              : T("{name}, {group}: {state}", {
                  name: sup.name,
                  group,
                  state: T(GROUP_STATES[st.state].label),
                }),
            detail: st.ok
              ? T("Plan a new supplier audit including analysis results before the approval ends.")
              : st.todo.map((t) => T(t, { n: st.listeriaOpen })).join(" "),
            source_type: "suppliers",
            source_id: sup.id,
            source_label: sup.name,
            evidence: [
              { label: T("Product group"), value: group },
              { label: T("Approved until"), value: st.approvedUntil ? d(st.approvedUntil) : T("never") },
            ],
          },
        ];
      });
    },
  },
  {
    key: "positions_open",
    name: "Open positions",
    description: "Reminds QA of supplier management positions that are still open.",
    area: "Suppliers",
    defaultAutonomy: "signal",
    allowed: ["signal"],
    defaultParams: { days: 30 },
    paramLabels: { days: "Signal after this many days open" },
    run: (s, p) =>
      (s.positions ?? [])
        .filter((x) => x.status === "open" && daysBetween(x.created_at.slice(0, 10), s.today) >= p.days)
        .map((x) => ({
          fingerprint: `position_open:${x.id}`,
          severity: "info" as const,
          title: T("Position still open: {title}", { title: T(x.title) }),
          detail: x.question ? T(x.question) : T("Decide it in Settings, Suppliers, Positions."),
          source_type: "positions",
          source_id: x.id,
          source_label: T(x.title),
          evidence: [{ label: T("Open since"), value: d(x.created_at.slice(0, 10)) }],
        })),
  },
  {
    key: "goods_in_supplier",
    name: "Goods in from unapproved suppliers",
    description: "Checks each delivery for the supplier's status and certificates.",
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
          if (sup.status !== "approved")
            problems.push(T("supplier status is {status}", { status: T(sup.status) }));
          if (expired.length)
            problems.push(T("{v0} expired", { v0: expired.map((c) => c.scheme).join(", ") }));
          if (!problems.length) return [];
          if (hasHold(s, d.batch, d.id)) return [];
          return [
            {
              fingerprint: `goods_in_supplier:${d.id}`,
              severity: "critical" as const,
              title: T("{material} batch {batch} accepted while {v2}", {
                material: d.material,
                batch: d.batch,
                v2: problems.join(T(" and ")),
              }),
              detail: T(
                "Delivery {number} from {name} was accepted on {received_on}. Hold the material until its suitability is confirmed.",
                { number: d.number, name: sup.name, received_on: fmtDate(d.received_on) },
              ),
              source_type: "deliveries",
              source_id: d.id,
              source_label: d.number,
              evidence: [
                { label: T("Supplier"), value: `${sup.name} (${T(sup.status)})` },
                { label: T("Risk"), value: T(sup.risk) },
                ...expired.map((c) => ({
                  label: c.scheme,
                  value: T("expired {valid_until}", { valid_until: fmtDate(c.valid_until) }),
                })),
              ],
              proposal: {
                kind: "hold",
                title: T("Hold {material} batch {batch}", { material: d.material, batch: d.batch }),
                fields: {
                  item: d.material,
                  batch: d.batch,
                  item_kind: "raw_material",
                  quantity: d.quantity,
                  unit: d.unit,
                  reason: T("Supplier non-conformity"),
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
                  reason: T("Supplier non-conformity"),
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
          const body = T(
            "Dear {v0},\n\nWe received {material}, batch {batch}, on {received_on} without a certificate of analysis. Please send it so we can release the material.\n\nKind regards,\nQuality department",
            {
              v0: sup?.name ?? T("supplier"),
              material: d.material,
              batch: d.batch,
              received_on: fmtDate(d.received_on),
            },
          );
          return [
            {
              fingerprint: `goods_in_coa:${d.id}`,
              severity: "warning" as const,
              title: T("{material} batch {batch}: no certificate of analysis", {
                material: d.material,
                batch: d.batch,
              }),
              detail: T("Delivery {number} from {v1}. Request the certificate before the material is used.", {
                number: d.number,
                v1: sup?.name ?? T("unknown supplier"),
              }),
              source_type: "deliveries",
              source_id: d.id,
              source_label: d.number,
              evidence: [
                { label: T("Received"), value: fmtDate(d.received_on) },
                { label: T("Received by"), value: d.received_by ?? T("n/a") },
              ],
              proposal: {
                kind: "message",
                title: T("Request certificate of analysis"),
                fields: { to: sup?.contact_email, body },
              },
              effect: {
                kind: "send_message",
                to: sup?.contact_email ?? "",
                subject: T("Certificate of analysis {batch}", { batch: d.batch }),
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
            title: T("{number} is {days} days overdue", { number: a.number, days }),
            detail: T('"{title}", owned by {v1}.{v2}', {
              title: a.title,
              v1: personName(s, a.owner_id),
              v2: a.food_safety ? T(" This action relates to food safety.") : "",
            }),
            source_type: "actions",
            source_id: a.id,
            source_label: a.number,
            evidence: [
              { label: T("Due"), value: d(a.due_date) },
              { label: T("Owner"), value: personName(s, a.owner_id) },
            ],
            effect: {
              kind: "send_message" as const,
              to: owner?.email ?? "",
              subject: T("Reminder: {number} is overdue", { number: a.number }),
              body: T(
                'Hi {v0},\n\n{number} "{title}" was due on {due_date}. Please update it or agree a new date with quality.',
                {
                  v0: owner?.full_name.split(" ")[0] ?? T("there"),
                  number: a.number,
                  title: a.title,
                  due_date: d(a.due_date),
                },
              ),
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
            title: T("{v0} {v1} complaints about {product} in {days} days", {
              v0: g.length,
              v1: g[0].category.toLowerCase(),
              product: g[0].product,
              days: p.days,
            }),
            detail: T(
              "Separate complaints may share one cause. Investigate them together, including the batches and production dates.",
            ),
            source_type: "complaints",
            source_id: g[0].id,
            source_label: g.map((c) => c.number).join(", "),
            evidence: g.map((c) => ({
              label: c.number,
              value: T("{received_on}, batch {v1}", { received_on: c.received_on, v1: c.batch ?? T("n/a") }),
            })),
            proposal: {
              kind: "action",
              title: T("Joint investigation: {v0} in {product}", {
                v0: g[0].category.toLowerCase(),
                product: g[0].product,
              }),
              fields: { food_safety: g.some((c) => c.food_safety) },
            },
            effect: {
              kind: "create_action" as const,
              fields: {
                title: T("Joint investigation: {v0} in {product}", {
                  v0: g[0].category.toLowerCase(),
                  product: g[0].product,
                }),
                description: T("Complaints {v0} share product and category.", {
                  v0: g.map((c) => c.number).join(", "),
                }),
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
          title: T("{number} on hold for {created_at} days", {
            number: h.number,
            created_at: daysBetween(h.created_at.slice(0, 10), s.today),
          }),
          detail: T(
            "{item}, batch {batch} ({reason}). Decide on release, rework or disposal; stock on hold ties up space and may pass its shelf life.",
            { item: h.item, batch: h.batch, reason: h.reason },
          ),
          source_type: "holds",
          source_id: h.id,
          source_label: h.number,
          evidence: [
            { label: T("Quantity"), value: h.quantity ? `${fmt(h.quantity)} ${h.unit ?? ""}` : T("n/a") },
            { label: T("Location"), value: h.location ?? T("n/a") },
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
                ? T("{code} {title}: review {v2} days overdue", { code: d.code, title: d.title, v2: -days })
                : T("{code} {title}: review due in {days} days", { code: d.code, title: d.title, days }),
            detail: T("Owner: {v0}. Current version {v1}.", {
              v0: personName(s, d.owner_id),
              v1: d.current_version ?? T("none"),
            }),
            source_type: "documents",
            source_id: d.id,
            source_label: d.code,
            evidence: [{ label: T("Review date"), value: d.review_due_on! }],
            effect: {
              kind: "create_task" as const,
              fields: {
                title: T("Review {code} {title}", { code: d.code, title: d.title }),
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
            title: T("{v0} version {version} waits for approval", {
              v0: d?.code ?? T("Document"),
              version: v.version,
            }),
            detail: T("Submitted by {v0}: {change_reason}. Approval needs someone other than the author.", {
              v0: v.submitted_by ?? T("unknown"),
              change_reason: v.change_reason,
            }),
            source_type: "documents",
            source_id: d?.id ?? null,
            source_label: d?.code ?? "",
            evidence: [{ label: T("Submitted"), value: v.submitted_at?.slice(0, 10) ?? T("n/a") }],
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
