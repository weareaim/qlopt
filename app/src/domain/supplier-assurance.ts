// Assurance per supplier and product group, from Jan Posthumus' policy (beleid.ts), within NVWA Informatieblad 64
// measure 3 (audit) with analyses:
//  - a supplier audit including analysis results before the first delivery;
//  - a trade product is approved for the validity of the audit (position audit_validity, standard 3 years);
//  - private label and products for further processing also need a decided analysis frequency and a decided
//    Listeria outcome for every article that is (or may be) a ready-to-eat food.
// Pure functions; texts are English source texts shown through tr().
import { listeriaApplies } from "./listeria";
import type { ISODate, Position, SupplierArticle, SupplierProductGroup } from "./types";

export type ProductType = "trade" | "private_label" | "processing";
export type GroupState = "new" | "rejected" | "in_progress" | "approved" | "expired";

export const GROUP_STATES: Record<GroupState, { label: string; tone: "neutral" | "bad" | "warn" | "good" }> =
  {
    new: { label: "New: audit needed", tone: "neutral" },
    rejected: { label: "Audit rejected", tone: "bad" },
    in_progress: { label: "In progress", tone: "warn" },
    approved: { label: "Approved", tone: "good" },
    expired: { label: "Approval expired", tone: "bad" },
  };

export const FREQUENCIES = {
  monthly: "Monthly",
  bimonthly: "Every two months",
  quarterly: "Quarterly",
  half_yearly: "Every six months",
  yearly: "Yearly",
} as const;

/** Codes as an ERP or a spreadsheet may give them. */
export function parseProductType(raw: string | null | undefined): ProductType | null {
  const v = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  if (["pl", "privatelabel", "huismerk"].includes(v)) return "private_label";
  if (["handel", "handelsproduct", "hp", "trade", "tradeproduct"].includes(v)) return "trade";
  if (
    [
      "bewerking",
      "verdereverwerking",
      "verderebewerking",
      "verwerking",
      "vv",
      "grondstof",
      "processing",
    ].includes(v)
  )
    return "processing";
  return null;
}

/** The strictest type sets the requirements for a supplier and product group. */
export function strictestType(types: (ProductType | null | undefined)[]): ProductType {
  if (types.includes("private_label")) return "private_label";
  if (types.includes("processing")) return "processing";
  return "trade";
}

export const needsExtraAssurance = (t: ProductType) => t !== "trade";

/** Years an approved audit stays valid: the first number in the decided position audit_validity, else 3. */
export function auditValidityYears(positions: Pick<Position, "key" | "status" | "value">[]): number {
  const p = positions.find((x) => x.key === "audit_validity" && x.status === "decided");
  const n = Number(p?.value?.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(",", "."));
  return n > 0 && n < 50 ? n : 3;
}

export function addYears(d: ISODate, years: number): ISODate {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + Math.round(years * 12));
  return x.toISOString().slice(0, 10);
}

export type GroupStatus = {
  type: ProductType;
  state: GroupState;
  approvedUntil: ISODate | null;
  /** May this supplier deliver this product group (signal to the ERP). */
  ok: boolean;
  expiresSoon: boolean;
  /** English source texts; {n} is listeriaOpen. */
  todo: string[];
  listeriaOpen: number;
};

export function groupStatus(
  link: Pick<
    SupplierProductGroup,
    | "product_group_id"
    | "product_type"
    | "audit_on"
    | "audit_result"
    | "audit_includes_analyses"
    | "analysis_frequency"
  >,
  articles: Pick<
    SupplierArticle,
    "product_group_id" | "product_type" | "category" | "ready_to_eat" | "discontinued" | "listeria_outcome"
  >[],
  validityYears: number,
  today: ISODate,
): GroupStatus {
  const own = articles.filter((a) => a.product_group_id === link.product_group_id && !a.discontinued);
  const type = link.product_type ?? strictestType(own.map((a) => a.product_type));
  const listeriaOpen = needsExtraAssurance(type)
    ? own.filter((a) => listeriaApplies(a) && !a.listeria_outcome).length
    : 0;
  const base = { type, listeriaOpen, expiresSoon: false };
  if (!link.audit_on || !link.audit_result)
    return {
      ...base,
      state: "new",
      approvedUntil: null,
      ok: false,
      todo: ["Carry out and assess a supplier audit including analysis results"],
    };
  if (link.audit_result === "rejected")
    return {
      ...base,
      state: "rejected",
      approvedUntil: null,
      ok: false,
      todo: ["Audit rejected: handle the improvements and audit again"],
    };
  const approvedUntil = addYears(link.audit_on, validityYears);
  if (approvedUntil < today)
    return { ...base, state: "expired", approvedUntil, ok: false, todo: ["A new supplier audit is needed"] };
  const todo: string[] = [];
  if (!link.audit_includes_analyses) todo.push("Analysis results are missing from the audit");
  if (needsExtraAssurance(type)) {
    if (!link.analysis_frequency) todo.push("Decide the analysis frequency");
    if (listeriaOpen)
      todo.push(
        listeriaOpen === 1
          ? "Decide the Listeria outcome for 1 article"
          : "Decide the Listeria outcome for {n} articles",
      );
  }
  return {
    ...base,
    state: todo.length ? "in_progress" : "approved",
    approvedUntil,
    ok: todo.length === 0,
    expiresSoon: addYears(today, 0.25) > approvedUntil,
    todo,
  };
}

export interface DeliveryRow {
  supplier_ref: string | null;
  supplier_name: string;
  product_group_code: string | null;
  product_group_name: string | null;
  product_type: ProductType | null;
  status: GroupState | null;
  may_deliver: boolean;
  approved_until: ISODate | null;
  /** English source texts: what stops or soon stops the delivery. */
  open: string[];
}

/**
 * May each supplier deliver each linked product group: the supplier's own verdict (status, required documents)
 * and the assurance of the group. A supplier without linked groups gets one row on its own verdict.
 */
export function deliveryRows(
  suppliers: {
    id: string;
    name: string;
    external_ref?: string | null;
    verdict: { ok: boolean; reasons: string[] };
  }[],
  links: SupplierProductGroup[],
  groups: Pick<import("./types").ProductGroup, "id" | "code" | "name">[],
  articles: SupplierArticle[],
  validityYears: number,
  today: ISODate,
): DeliveryRow[] {
  const out: DeliveryRow[] = [];
  for (const s of suppliers) {
    const mine = links.filter((l) => l.supplier_id === s.id);
    const base = { supplier_ref: s.external_ref ?? null, supplier_name: s.name };
    if (!mine.length)
      out.push({
        ...base,
        product_group_code: null,
        product_group_name: null,
        product_type: null,
        status: null,
        may_deliver: s.verdict.ok,
        approved_until: null,
        open: s.verdict.reasons,
      });
    for (const l of mine) {
      const g = groups.find((x) => x.id === l.product_group_id);
      const st = groupStatus(
        l,
        articles.filter((a) => a.supplier_id === s.id),
        validityYears,
        today,
      );
      out.push({
        ...base,
        product_group_code: g?.code ?? null,
        product_group_name: g?.name ?? null,
        product_type: st.type,
        status: st.state,
        may_deliver: s.verdict.ok && st.ok,
        approved_until: st.approvedUntil,
        open: [...s.verdict.reasons, ...st.todo.map((t) => t.replace("{n}", String(st.listeriaOpen)))],
      });
    }
  }
  return out;
}

/** CSV with a semicolon (Excel in Dutch reads it directly). */
export function toCsv(header: string[], rows: (string | number | boolean | null)[][]): string {
  const cell = (v: string | number | boolean | null) => {
    const t = v === null ? "" : typeof v === "boolean" ? (v ? "ja" : "nee") : String(v);
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** Texts shown through tr(), for the translation check. */
export const assuranceTexts = () => [
  ...Object.values(GROUP_STATES).map((x) => x.label),
  ...Object.values(FREQUENCIES),
  "Carry out and assess a supplier audit including analysis results",
  "Audit rejected: handle the improvements and audit again",
  "A new supplier audit is needed",
  "Analysis results are missing from the audit",
  "Decide the analysis frequency",
  "Decide the Listeria outcome for 1 article",
  "Decide the Listeria outcome for {n} articles",
];
