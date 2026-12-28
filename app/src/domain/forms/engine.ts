// Form engine for online forms (supplier portal and QA). A form is data: steps with fields, and conditions
// as data instead of functions, so an organisation can keep its own copy (wizard, superadmin) and the
// database can store it. Filling in, checking on submit, showing to QA and printing use the same definition.
// Based on Jan Posthumus' formulier.ts; field keys never change: answers of suppliers refer to them.
import { isEmail } from "../email";
import { countryCode, normalizeCountry } from "../countries";

/** Answers: field key → value. Matrix cells as "<matrix>.<row>.<column>". Keys starting with "_" are context. */
export type FormData = Record<string, string | string[]>;

/**
 * A condition on the answers.
 * field: a field key; "$row.<col>" means a column in the same matrix row; "_type" etc. are context values.
 * is: equals one of the values; not: equals none of them; has: a ticked option list contains one of them;
 * filled: has any answer. all / any combine conditions.
 */
export type Cond =
  | { field: string; is: string | string[] }
  | { field: string; not: string | string[] }
  | { field: string; has: string | string[] }
  | { field: string; filled: boolean }
  | { all: Cond[] }
  | { any: Cond[] };

type Base = {
  key: string;
  label: string;
  help?: string;
  required?: boolean;
  /** Only shown (and only required) when the condition holds. */
  when?: Cond;
};

export type Field =
  | (Base & {
      type: "text" | "textarea" | "email" | "tel" | "date" | "number" | "country";
      unit?: string;
      /** Shown greyed out in an empty field, for the format only (name@company.com). */
      placeholder?: string;
      /** Date fields: a date in the past is not accepted (expiry date of a certificate). */
      notPast?: boolean;
    })
  | (Base & { type: "radio" | "checks"; options: string[]; optionsFrom?: "product_groups" })
  | (Base & { type: "check" })
  | (Base & {
      type: "file";
      info?: string;
      /** What AI reads from the file into the fields next to it; the supplier checks it. */
      reads?: "chain_certificate";
    })
  | { type: "info"; key: string; label: string; text: string[]; when?: Cond }
  | (Base & {
      type: "matrix";
      rows: { key: string; label: string; help?: string; other?: boolean }[];
      cols: Field[];
      /** Rows are ticked (stored as <matrix>.<row>.<rowCheck> = "Ja"); required = at least one row ticked. */
      rowCheck?: string;
    })
  | (Base & {
      type: "hazards";
      /** Must every hazard controlled with analyses have a recent result? */
      analysisRequired?: Cond;
    });

/**
 * uploads: in this step, also the upload places of these document types (keys) for the same article, so the
 * supplier adds its own documents without leaving the form. Each file is a document version of its own.
 * Shown at the end of the step, or below the field "after"; only when the condition holds.
 */
export type Step = {
  key: string;
  title: string;
  intro?: string;
  fields: Field[];
  uploads?: { intro: string; types: string[]; when?: Cond; after?: string };
};

export interface FormDefinition {
  key: string;
  title: string;
  /** Shown above the submit button. */
  submitNote?: string;
  steps: Step[];
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

export const YES = "Ja";
export const NO = "Nee";
export const JN = [YES, NO];
export const JNN = [YES, NO, "N.v.t."];

export const val = (d: FormData, k: string) => {
  const v = d[k];
  return Array.isArray(v) ? v.join(", ") : (v ?? "");
};
export const list = (d: FormData, k: string): string[] => {
  const v = d[k];
  return Array.isArray(v) ? v : v ? [v] : [];
};
export const has = (d: FormData, k: string, option: string) => list(d, k).includes(option);
const isEmpty = (d: FormData, k: string) => list(d, k).filter((x) => x.trim() !== "").length === 0;

export function slug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Placeholder for the customer's name in form texts. */
export const ORG = "{org}";
export const orgText = (s: string, org: string) =>
  s.startsWith(ORG)
    ? org.charAt(0).toUpperCase() + org.slice(1) + s.slice(ORG.length).replaceAll(ORG, org)
    : s.replaceAll(ORG, org);

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

const asList = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

/** Does the condition hold? row is the matrix row prefix ("<matrix>.<row>") for "$row." fields. */
export function holds(c: Cond | undefined, d: FormData, row?: string): boolean {
  if (!c) return true;
  if ("all" in c) return c.all.every((x) => holds(x, d, row));
  if ("any" in c) return c.any.some((x) => holds(x, d, row));
  const key = c.field.startsWith("$row.") ? `${row ?? ""}.${c.field.slice(5)}` : c.field;
  if ("is" in c) return asList(c.is).includes(val(d, key));
  if ("not" in c) return !asList(c.not).includes(val(d, key));
  if ("has" in c) return asList(c.has).some((o) => has(d, key, o));
  return c.filled === !isEmpty(d, key);
}

export const visible = (f: Field, d: FormData, row?: string) => holds(f.when, d, row);

/** Is this matrix row ticked? ("V.t." is an older notation.) */
export const rowChecked = (d: FormData, matrix: string, row: string, check: string) =>
  [YES, "V.t."].includes(val(d, `${matrix}.${row}.${check}`));

// ---------------------------------------------------------------------------
// Hazards per product group
// ---------------------------------------------------------------------------

/** A hazard the supplier must account for: from the customer's hazard analysis of raw materials. */
export type HazardRow = { id: string; group: string; groupName: string; name: string };

export const HAZARD_CONTROL = [
  "Uitvoeren analyses",
  "Opvragen analyses",
  "Eliminatie door eigen proces",
  "Anders",
];
export const ANALYSIS_CONTROL = ["Uitvoeren analyses", "Opvragen analyses"];
export const HAZARD_FREQ = ["Dagelijks", "Wekelijks", "Maandelijks", "Jaarlijks", "Anders"];
export const MAX_ANALYSIS_MONTHS = 6;

export const hz = (
  id: string,
  part:
    | "risico"
    | "onderbouwing"
    | "beheersing"
    | "beheersing_anders"
    | "frequentie"
    | "frequentie_anders"
    | "analyse"
    | "naam",
) => `hz.${id}.${part}`;

/**
 * Analysis results: uploaded once, then ticked at every hazard the result covers.
 * "hz.analyses" = the result ids; per id the file, the date and the product group it applies to.
 */
export const ANALYSES = "hz.analyses";
export const analysisFile = (id: string) => `hz.file.${id}`;
export const analysisDate = (id: string) => `hz.datum.${id}`;
export const analysisGroup = (id: string) => `hz.groep.${id}`;

/** Is the hazard a real risk controlled with analyses (so a frequency and a result belong to it)? */
export const usesAnalysis = (d: FormData, id: string) =>
  val(d, hz(id, "risico")) === YES && list(d, hz(id, "beheersing")).some((b) => ANALYSIS_CONTROL.includes(b));

/** The results ticked at this hazard that exist and belong to its product group. */
export const linkedAnalyses = (d: FormData, h: HazardRow) =>
  usesAnalysis(d, h.id)
    ? list(d, hz(h.id, "analyse")).filter(
        (a) => list(d, ANALYSES).includes(a) && val(d, analysisGroup(a)) === h.group,
      )
    : [];

/** Free rows for a product group the customer does not list. */
export const OTHER_HAZARD_ROWS = ["o1", "o2", "o3"];

/** The hazards of the chosen product groups (plus free rows for "other"). */
export function hazardsFor(d: FormData, register: HazardRow[]): HazardRow[] {
  const groups = list(d, "productgroepen");
  const rows = register.filter((h) => groups.includes(h.group));
  if (val(d, "overige_groep"))
    for (const o of OTHER_HAZARD_ROWS)
      rows.push({ id: o, group: "overige", groupName: val(d, "overige_groep"), name: "" });
  return rows;
}

/** Not older than MAX_ANALYSIS_MONTHS (and not in the future). */
export function isRecent(date: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCMonth(limit.getUTCMonth() - MAX_ANALYSIS_MONTHS);
  return date >= limit.toISOString().slice(0, 10) && date <= today;
}

// ---------------------------------------------------------------------------
// Checking on submit
// ---------------------------------------------------------------------------

export type Missing = { step: number; label: string };

/**
 * What is still to fill in. t translates the form's texts into the reader's language (default: as written).
 */
export function missingFields(
  form: Pick<FormDefinition, "steps">,
  d: FormData,
  register: HazardRow[] = [],
  today = new Date().toISOString().slice(0, 10),
  t: (s: string) => string = (s) => s,
): Missing[] {
  const out: Missing[] = [];
  form.steps.forEach((step, i) => {
    for (const f of step.fields) {
      if (f.type === "info" || !visible(f, d)) continue;
      if (f.type === "hazards") {
        const required = Boolean(f.analysisRequired) && holds(f.analysisRequired, d);
        for (const h of hazardsFor(d, register)) {
          if (h.group === "overige" && !val(d, hz(h.id, "naam"))) continue; // empty free row
          const label = hazardLabel(h, d, t);
          const risk = val(d, hz(h.id, "risico"));
          if (!risk) out.push({ step: i, label: `${label} (${t("reëel risico?")})` });
          else if (risk === NO && !val(d, hz(h.id, "onderbouwing")))
            out.push({ step: i, label: `${label} (${t("onderbouwing")})` });
          else if (risk === YES && isEmpty(d, hz(h.id, "beheersing")))
            out.push({ step: i, label: `${label} (${t("beheersing")})` });
          else if (usesAnalysis(d, h.id) && isEmpty(d, hz(h.id, "frequentie")))
            out.push({ step: i, label: `${label} (${t("frequentie")})` });
          if (usesAnalysis(d, h.id) && h.group !== "overige") {
            const linked = linkedAnalyses(d, h);
            if (!linked.length && required)
              out.push({ step: i, label: `${label} (${t("analyse-uitslag")})` });
            else if (linked.some((a) => !isRecent(val(d, analysisDate(a)), today)))
              out.push({
                step: i,
                label: `${label} (${t("datum analyse ontbreekt of ouder dan 6 maanden")})`,
              });
          }
        }
        continue;
      }
      const fl = t(f.label);
      if (f.type === "matrix") {
        if (f.rowCheck) {
          const on = f.rows.filter((r) => rowChecked(d, f.key, r.key, f.rowCheck!));
          if (f.required && on.length === 0) out.push({ step: i, label: fl });
          for (const r of on)
            if (r.other && isEmpty(d, `${f.key}.${r.key}.omschrijving`))
              out.push({ step: i, label: `${fl}: ${t(r.label)}, ${t("namelijk")}` });
        }
        for (const r of f.rows) {
          if (f.rowCheck && !rowChecked(d, f.key, r.key, f.rowCheck)) continue;
          for (const c of f.cols) {
            if (c.type === "info" || c.type === "hazards" || c.type === "matrix") continue;
            if (!visible(c, d, `${f.key}.${r.key}`)) continue;
            if (c.required && isEmpty(d, `${f.key}.${r.key}.${c.key}`))
              out.push({ step: i, label: `${fl}: ${t(r.label)}` });
          }
        }
        continue;
      }
      if (f.required && isEmpty(d, f.key)) out.push({ step: i, label: fl });
      else if (!isEmpty(d, f.key) && invalidValue(f, val(d, f.key), today))
        out.push({ step: i, label: `${fl} (${t(invalidValue(f, val(d, f.key), today)!)})` });
    }
  });
  return out.filter((m, i) => out.findIndex((x) => x.label === m.label) === i);
}

/**
 * Why a filled-in answer cannot be accepted, in the form's language (Dutch, translated by t), or null.
 * Checked on screen while filling in and again on the server when submitting.
 */
export function invalidValue(
  f: Field,
  v: string,
  today = new Date().toISOString().slice(0, 10),
): string | null {
  if (!v.trim()) return null;
  if (f.type === "email" && !isEmail(v)) return "geen geldig e-mailadres";
  if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return "geen geldige datum";
  if (f.type === "date" && f.notPast && v < today) return "deze datum is verstreken";
  if (f.type === "number" && !/^-?\d+([.,]\d+)?$/.test(v.trim())) return "geen getal";
  return null;
}

/** "Product group: hazard", as shown to the supplier and in the missing list. */
export function hazardLabel(h: HazardRow, d: FormData, t: (s: string) => string = (s) => s) {
  if (h.group === "overige")
    return `${t("Overige")}: ${val(d, "overige_groep")}: ${val(d, hz(h.id, "naam"))}`;
  return `${h.groupName}: ${h.name}`;
}

/** Field keys of a step (to clear unticked boxes when saving a step). */
export const stepPrefixes = (step: Step) => step.fields.filter((f) => f.type !== "info").map((f) => f.key);
export const belongsTo = (key: string, prefixes: string[]) =>
  prefixes.some((p) => key === p || key.startsWith(`${p}.`));

/** Answered anew with every version (signature, date); they never count as a change and are not carried over. */
export const ALWAYS_NEW = [
  "datum",
  "verklaring",
  "wijzigingsprocedure",
  "onderteken_akkoord",
  "onderteken_naam",
  "onderteken_functie",
];

/** A new version starts from the previous answers, without signature and context. */
export function carryOver(prev: FormData): FormData {
  const out: FormData = {};
  for (const [k, v] of Object.entries(prev)) if (!k.startsWith("_") && !ALWAYS_NEW.includes(k)) out[k] = v;
  return out;
}

/** Labels of the answers that differ from the previous version (for QA). */
export function changedFields(form: Pick<FormDefinition, "steps">, d: FormData, prev: FormData): string[] {
  const out: string[] = [];
  for (const step of form.steps)
    for (const f of step.fields) {
      if (f.type === "info" || ALWAYS_NEW.includes(f.key)) continue;
      if (f.type === "hazards") {
        const keys = new Set(
          [...Object.keys(d), ...Object.keys(prev)].filter(
            (k) => k.startsWith("hz.") && val(d, k) !== val(prev, k),
          ),
        );
        if (keys.size) out.push(f.label);
        continue;
      }
      if (f.type === "matrix") {
        for (const r of f.rows) {
          const p = `${f.key}.${r.key}.`;
          const keys = new Set([...Object.keys(d), ...Object.keys(prev)].filter((k) => k.startsWith(p)));
          if ([...keys].some((k) => val(d, k) !== val(prev, k))) out.push(`${f.label}: ${r.label}`);
        }
        continue;
      }
      if (val(d, f.key) !== val(prev, f.key)) out.push(f.label);
    }
  return out;
}

/** Only the answers that belong to visible fields (hidden answers are dropped on submit). */
export function cleanAnswers(form: Pick<FormDefinition, "steps">, d: FormData): FormData {
  const out: FormData = {};
  const keep = (k: string) => {
    if (d[k] !== undefined) out[k] = d[k];
  };
  for (const step of form.steps)
    for (const f of step.fields) {
      if (f.type === "info" || !visible(f, d)) continue;
      if (f.type === "matrix" || f.type === "hazards") {
        const p = `${f.key}.`;
        for (const k of Object.keys(d))
          if (k.startsWith(p)) {
            if (f.type === "matrix") {
              const [, row, col] = k.split(".");
              const c = f.cols.find((x) => x.key === col);
              if (c && !visible(c, d, `${f.key}.${row}`)) continue;
            }
            keep(k);
          }
        continue;
      }
      keep(f.key);
    }
  for (const k of Object.keys(d)) if (k.startsWith("_")) keep(k);
  return out;
}

// ---------------------------------------------------------------------------
// Pre-filling from a document (AI): which answers may be proposed, and checking a proposal
// ---------------------------------------------------------------------------

export interface PrefillTarget {
  key: string;
  label: string;
  type: "text" | "textarea" | "email" | "tel" | "date" | "number" | "country" | "radio" | "checks";
  options?: string[];
}

/**
 * The answers AI may propose: plain fields and matrix cells. Never declarations, signatures, files,
 * hazards or the customer's product groups: those the supplier answers itself.
 */
export function prefillTargets(form: Pick<FormDefinition, "steps">): PrefillTarget[] {
  const out: PrefillTarget[] = [];
  const plain = (f: Field, key: string, label: string) => {
    if (ALWAYS_NEW.includes(f.key)) return;
    if (f.type === "radio") out.push({ key, label, type: "radio", options: f.options });
    else if (f.type === "checks" && !f.optionsFrom)
      out.push({ key, label, type: "checks", options: f.options });
    else if (["text", "textarea", "email", "tel", "date", "number", "country"].includes(f.type))
      out.push({ key, label, type: f.type as PrefillTarget["type"] });
  };
  for (const step of form.steps)
    for (const f of step.fields) {
      if (f.type === "matrix") {
        for (const r of f.rows)
          for (const c of f.cols) {
            if (c.key === f.rowCheck) continue;
            plain(c, `${f.key}.${r.key}.${c.key}`, `${f.label}: ${r.label}: ${c.label}`);
          }
        if (f.rowCheck)
          for (const r of f.rows)
            out.push({
              key: `${f.key}.${r.key}.${f.rowCheck}`,
              label: `${f.label}: ${r.label}`,
              type: "radio",
              options: [YES],
            });
        continue;
      }
      plain(f, f.key, f.label);
    }
  return out;
}

/** A proposed value, made to fit its field; null when it does not fit. */
export function fitProposal(target: PrefillTarget, value: unknown): string | string[] | null {
  if (target.type === "checks") {
    const v = (Array.isArray(value) ? value : [value]).filter(
      (x): x is string => typeof x === "string" && target.options!.includes(x),
    );
    return v.length ? v : null;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.trim().slice(0, 2000);
  if (target.type === "radio") return target.options!.includes(v) ? v : null;
  if (target.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  if (target.type === "number") return /^-?\d+([.,]\d+)?$/.test(v) ? v : null;
  if (target.type === "email") return isEmail(v) ? v.toLowerCase() : null;
  if (target.type === "country") return countryCode(v) ? normalizeCountry(v) : null;
  return v;
}

/**
 * The form as an organisation asks it: without the questions it switched off (form_settings.hidden).
 * A hidden question is not shown, not required and not kept; steps left without questions disappear.
 */
export function withHidden<F extends Pick<FormDefinition, "steps">>(
  form: F,
  hidden: string[] | undefined,
): F {
  if (!hidden?.length) return form;
  const steps = form.steps
    .map((s) => ({
      ...s,
      fields: s.fields
        .filter((f) => !hidden.includes(f.key))
        .map((f) => {
          if ((f.type !== "radio" && f.type !== "checks") || f.optionsFrom) return f;
          const options = f.options.filter((o) => !hidden.includes(optionKey(f.key, o)));
          // Never leave a question without answers to choose from.
          return options.length && options.length < f.options.length ? { ...f, options } : f;
        }),
    }))
    .filter((s) => s.fields.some((f) => f.type !== "info") || s.uploads);
  return { ...form, steps };
}

/** An answer option an organisation does not offer is kept in form_settings.hidden as "<question>::<option>". */
export const optionKey = (field: string, option: string) => `${field}::${option}`;

/** Questions an organisation may switch off: everything except the signature and declarations of truth. */
export const ALWAYS_ASKED = [
  "verklaring",
  "onderteken_akkoord",
  "onderteken_naam",
  "onderteken_functie",
  "naam",
  "datum",
];
