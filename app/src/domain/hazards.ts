// Hazard analysis of raw materials: outcome per hazard and reading a hazard analysis (G&R) into the register.
// Rules from Jan Posthumus' supplier app (lib/risico.ts, server/haccp.ts). The outcome rule mirrors the
// database guard (db/migrations/0015_hazard_analysis.sql); the database decides, these functions let the
// screen show the same before saving and plan an import. Pure functions only, so they are tested.
import type { Hazard, HazardCategory, HazardControl, HazardMethod, ProductGroup, RiskLevel } from "./types";

export const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high"];
export const HAZARD_CATEGORIES: HazardCategory[] = ["microbiological", "chemical", "physical", "allergen"];
export const HAZARD_CONTROLS: HazardControl[] = ["supplier", "own_process", "both"];

export type Method = Pick<HazardMethod, "scale" | "medium_from" | "high_from" | "secure_levels">;
export const DEFAULT_METHOD: Method = {
  scale: 3,
  medium_from: 3,
  high_from: 6,
  secure_levels: ["medium", "high"],
};

/** A method the database accepts, or an English reason why not. */
export function methodProblem(m: Method): string | null {
  if (!Number.isInteger(m.scale) || m.scale < 2 || m.scale > 10) return "The scale runs from 2 to 10.";
  if (!Number.isInteger(m.medium_from) || m.medium_from < 1) return "Medium starts at a score of 1 or more.";
  if (!Number.isInteger(m.high_from) || m.high_from <= m.medium_from) return "High starts above medium.";
  if (m.high_from > m.scale * m.scale) return "High cannot start above the highest possible score.";
  return null;
}

export function levelFromScore(likelihood: number, severity: number, m: Method): RiskLevel {
  const score = likelihood * severity;
  return score >= m.high_from ? "high" : score >= m.medium_from ? "medium" : "low";
}

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** The outcome as a risk class in the source: text, colour or letter. Unknown gives null. */
export function levelFromText(raw: string | null | undefined): RiskLevel | null {
  const t = plain(raw ?? "");
  if (!t) return null;
  if (/\b(hoog|high|rood|red|ernstig|kritisch|critical|significant)\b|^h$/.test(t)) return "high";
  if (/\b(midden|middel|medium|matig|gemiddeld|oranje|orange|amber|geel|yellow)\b|^m$/.test(t))
    return "medium";
  if (/\b(laag|low|groen|green|gering|verwaarloosbaar|nihil)\b|^l$/.test(t)) return "low";
  return null;
}

export const mustSecure = (level: RiskLevel | null | undefined, m: Method) =>
  Boolean(level && m.secure_levels.includes(level));

/** What the database will set: outcome, its source and text, and whether to secure via the supplier. */
type Outcome = Pick<Hazard, "risk_level" | "risk_source" | "risk_raw" | "relevant">;
export function withOutcome<T extends Partial<Hazard>>(h: T, m: Method): T & Outcome {
  const source = h.risk_source ?? "score";
  if (source === "score") {
    const level =
      h.likelihood != null && h.severity != null ? levelFromScore(h.likelihood, h.severity, m) : null;
    return {
      ...h,
      risk_level: level,
      risk_source: level ? "score" : null,
      risk_raw: level ? `${h.likelihood} x ${h.severity} = ${h.likelihood! * h.severity!}` : null,
      relevant: level ? mustSecure(level, m) : (h.relevant ?? true),
    };
  }
  return {
    ...h,
    risk_level: h.risk_level ?? null,
    risk_source: source,
    risk_raw: h.risk_raw ?? null,
    relevant: h.risk_level ? mustSecure(h.risk_level, m) : (h.relevant ?? true),
  };
}

/** Kind of hazard from the source's column, or guessed from its name. */
export function guessCategory(raw: string | null | undefined, hazard: string): HazardCategory {
  const s = plain(`${raw ?? ""} ${raw ? "" : hazard}`);
  if (/allergeen|allergen/.test(s)) return "allergen";
  if (
    /micro|bacter|salmonella|listeria|coli|campylobacter|stafylok|staphylo|clostrid|botul|virus|schimmel|mould|mold|gist|yeast/.test(
      s,
    )
  )
    return "microbiological";
  if (
    /fysisch|physical|glas|glass|metaal|metal|vreemd|foreign|steen|stone|hout|wood|splinter|plastic|harde delen|bone|bot/.test(
      s,
    )
  )
    return "physical";
  return "chemical";
}

// ---------------------------------------------------------------------------
// Reading a hazard analysis (G&R raw materials)
// ---------------------------------------------------------------------------

/** One line of a hazard analysis: a product group (or raw material) and a hazard. */
export interface RegisterRow {
  groupCode?: string | null;
  groupName: string;
  hazard: string;
  category?: string | null;
  likelihood?: number | null;
  severity?: number | null;
  /** Risk class or score as in the source, for example "Hoog", "Rood" or "12". */
  riskText?: string | null;
  relevant?: boolean | null;
  notes?: string | null;
}

type Col = keyof Omit<RegisterRow, "relevant"> | "relevant";
const COLUMNS: [Col, RegExp][] = [
  ["groupCode", /^(productgroep )?code$|^pg code$|^group code$/],
  ["groupName", /productgroep|grondstof|productcategorie|product group|raw material/],
  ["hazard", /gevaar|hazard/],
  ["category", /soort|categorie|type gevaar|aard|category|type of hazard/],
  ["likelihood", /^kans|waarschijnlijkheid|likelihood|probability/],
  ["severity", /^ernst|severity/],
  [
    "riskText",
    /^risico$|risicoklasse|risiconiveau|risico niveau|risicoscore|risico score|uitkomst|classificatie|^score$|^klasse$|^risk$|risk class|risk level|outcome/,
  ],
  ["relevant", /relevant|significant|hoger risico|beheersen|borgen|to secure/],
  ["notes", /onderbouwing|toelichting|motivatie|bron|rationale|justification|source/],
];

const score = (t: string) => {
  const n = Number.parseInt(t, 10);
  return n >= 1 && n <= 10 ? n : null;
};
const yesNo = (t: string): boolean | null => {
  const s = plain(t);
  if (!s) return null;
  if (/^(ja|j|yes|y|x|1|true|relevant|hoog|hoger)/.test(s)) return true;
  if (/^(nee|n|no|0|false|niet|laag)/.test(s)) return false;
  return null;
};

/**
 * Finds the header row (product group and hazard columns) in the first 20 rows of a sheet and reads the lines
 * below it. An empty product group means the same as the line above, as in most G&R spreadsheets.
 */
export function rowsFromTable(table: string[][]): RegisterRow[] | null {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cols: Partial<Record<Col, number>> = {};
    table[r].forEach((cell, c) => {
      const t = plain(cell ?? "")
        .replace(/[^a-z0-9 ]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      for (const [key, re] of COLUMNS)
        if (cols[key] === undefined && re.test(t)) {
          cols[key] = c;
          break;
        }
    });
    if (cols.groupName === undefined || cols.hazard === undefined) continue;
    const rows: RegisterRow[] = [];
    let lastGroup = "";
    let lastCode = "";
    for (const line of table.slice(r + 1)) {
      const get = (k: Col) => (cols[k] === undefined ? "" : String(line[cols[k]!] ?? "").trim());
      const group = get("groupName") || lastGroup;
      const code = get("groupCode") || (get("groupName") ? "" : lastCode);
      const hazard = get("hazard");
      lastGroup = group;
      lastCode = code;
      if (!group || !hazard) continue;
      rows.push({
        groupCode: code || null,
        groupName: group.slice(0, 200),
        hazard: hazard.slice(0, 200),
        category: get("category") || null,
        likelihood: score(get("likelihood")),
        severity: score(get("severity")),
        riskText: get("riskText").slice(0, 100) || null,
        relevant: cols.relevant === undefined ? null : yesNo(get("relevant")),
        notes: get("notes").slice(0, 2000) || null,
      });
    }
    if (rows.length) return rows;
  }
  return null;
}

/** Outcome of one source line: a risk class or score in the source first, else likelihood x severity. */
export function rowOutcome(
  r: RegisterRow,
  m: Method,
): Pick<Hazard, "risk_level" | "risk_source" | "risk_raw"> | null {
  const text = r.riskText?.trim() ?? "";
  if (r.likelihood != null && r.severity != null && r.likelihood <= m.scale && r.severity <= m.scale)
    return { risk_level: levelFromScore(r.likelihood, r.severity, m), risk_source: "score", risk_raw: null };
  const fromText = levelFromText(text);
  if (fromText) return { risk_level: fromText, risk_source: "outcome", risk_raw: text };
  const n = Number(text.replace(",", "."));
  if (text && Number.isFinite(n))
    return {
      risk_level: n >= m.high_from ? "high" : n >= m.medium_from ? "medium" : "low",
      risk_source: "outcome",
      risk_raw: `Score ${text}`,
    };
  return null;
}

export interface PlannedGroup {
  key: string;
  name: string;
  code: string;
  existing: ProductGroup | null;
}

export interface PlannedHazard {
  groupKey: string;
  existing: Hazard | null;
  /** Values to write: for a new hazard all of them, for an existing one what changes. */
  values: Partial<Hazard>;
  level: RiskLevel | null;
  /** Likelihood or severity above the scale: read as text only. */
  outOfScale: boolean;
}

export interface ImportPlan {
  groups: PlannedGroup[];
  hazards: PlannedHazard[];
  summary: {
    groupsNew: number;
    groupsMatched: number;
    hazardsNew: number;
    hazardsUpdated: number;
    hazardsRestored: number;
    low: number;
    medium: number;
    high: number;
    unknown: number;
    toSecure: number;
    outOfScale: number;
    /** Existing hazards whose outcome QA set by hand: that outcome stays. */
    keptManual: number;
  };
  /** In the register but not in the source: left as they are (QA decides). */
  notInSource: { group: string; hazard: string }[];
}

const key = (s: string) =>
  plain(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function codeFrom(name: string, taken: Set<string>) {
  const base = key(name).replace(/ /g, "-").toUpperCase().slice(0, 20) || "PG";
  let code = base;
  for (let i = 2; taken.has(code.toLowerCase()); i++) code = `${base}-${i}`;
  taken.add(code.toLowerCase());
  return code;
}

/**
 * The proposal for reading a hazard analysis into the register. Product groups match on code or name,
 * hazards on name within their group. Nothing is removed: what is not in the source is only reported.
 */
export function planImport(
  rows: RegisterRow[],
  groups: ProductGroup[],
  hazards: Hazard[],
  m: Method,
): ImportPlan {
  const taken = new Set(groups.map((g) => g.code.toLowerCase()));
  const plan: ImportPlan = {
    groups: [],
    hazards: [],
    summary: {
      groupsNew: 0,
      groupsMatched: 0,
      hazardsNew: 0,
      hazardsUpdated: 0,
      hazardsRestored: 0,
      low: 0,
      medium: 0,
      high: 0,
      unknown: 0,
      toSecure: 0,
      outOfScale: 0,
      keptManual: 0,
    },
    notInSource: [],
  };
  const seen = new Set<string>();
  const planned = new Set<string>();
  for (const r of rows) {
    const gKey = r.groupCode?.trim()
      ? `code:${r.groupCode.trim().toLowerCase()}`
      : `name:${key(r.groupName)}`;
    let g = plan.groups.find((x) => x.key === gKey);
    if (!g) {
      const existing =
        (r.groupCode && groups.find((x) => x.code.toLowerCase() === r.groupCode!.trim().toLowerCase())) ||
        groups.find((x) => key(x.name) === key(r.groupName)) ||
        null;
      g = {
        key: gKey,
        name: existing?.name ?? r.groupName,
        code: existing?.code ?? (r.groupCode?.trim() || codeFrom(r.groupName, taken)),
        existing,
      };
      plan.groups.push(g);
      if (existing) plan.summary.groupsMatched++;
      else plan.summary.groupsNew++;
    }
    const hKey = `${gKey}|${key(r.hazard)}`;
    if (planned.has(hKey)) continue; // the same hazard twice in the source: the first line counts
    planned.add(hKey);
    const existing =
      (g.existing &&
        hazards.find((h) => h.product_group_id === g!.existing!.id && key(h.name) === key(r.hazard))) ||
      null;
    const outOfScale = (r.likelihood ?? 0) > m.scale || (r.severity ?? 0) > m.scale;
    const outcome = rowOutcome(r, m);
    const level = outcome?.risk_level ?? null;
    plan.summary[level ?? "unknown"]++;
    if (outOfScale) plan.summary.outOfScale++;
    const secure = level ? mustSecure(level, m) : (r.relevant ?? existing?.relevant ?? true);
    if (secure) plan.summary.toSecure++;
    const values: Partial<Hazard> = {
      category: guessCategory(r.category, r.hazard),
      ...(!outOfScale && r.likelihood != null ? { likelihood: r.likelihood } : {}),
      ...(!outOfScale && r.severity != null ? { severity: r.severity } : {}),
      ...(outcome
        ? { risk_level: outcome.risk_level, risk_source: outcome.risk_source, risk_raw: outcome.risk_raw }
        : {}),
      ...(!level && r.relevant != null ? { relevant: r.relevant } : {}),
      ...(r.notes ? { rationale: r.notes } : {}),
    };
    if (existing) {
      seen.add(existing.id);
      if (existing.risk_source === "manual") {
        // QA decided this outcome by hand, with a reason: the import does not overrule it.
        delete values.risk_level;
        delete values.risk_source;
        delete values.risk_raw;
        plan.summary.keptManual++;
      }
      if (existing.archived_at) plan.summary.hazardsRestored++;
      else plan.summary.hazardsUpdated++;
      plan.hazards.push({
        groupKey: gKey,
        existing,
        values: { ...values, archived_at: null },
        level,
        outOfScale,
      });
    } else {
      plan.summary.hazardsNew++;
      plan.hazards.push({
        groupKey: gKey,
        existing: null,
        values: { name: r.hazard, source: "import", control: "supplier", ...values },
        level,
        outOfScale,
      });
    }
  }
  const touched = new Set(plan.groups.map((g) => g.existing?.id).filter(Boolean));
  for (const h of hazards) {
    if (h.archived_at || seen.has(h.id) || !touched.has(h.product_group_id)) continue;
    plan.notInSource.push({
      group: groups.find((x) => x.id === h.product_group_id)?.name ?? "",
      hazard: h.name,
    });
  }
  return plan;
}
