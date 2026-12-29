// Importing suppliers and articles from an Excel or CSV list (ERP export, supplier overview).
// Pure functions: guessing which column is what, recognising existing suppliers (number first, then name,
// as in Jan Posthumus' koppelen.ts) and the plan of what will be added or changed. QA sees the plan first.
import type { ProductGroup, Supplier, SupplierArticle, SupplierType } from "./types";
import { isEmail, normalizeEmail } from "./email";
import { normalizeCountry } from "./countries";
import { kindForTypes } from "./templates/suppliers";

export type ImportTarget =
  | "supplier_ref"
  | "supplier_name"
  | "supplier_type"
  | "contact_email"
  | "country"
  | "article_number"
  | "article_name"
  | "product_group"
  | "product_type"
  | "shelf_life_days"
  | "ph"
  | "aw"
  | "ean"
  | "discontinued";

/** Target fields with English labels (shown through tr) and the column names they are recognised by. */
export const IMPORT_TARGETS: { key: ImportTarget; label: string; match: RegExp }[] = [
  {
    key: "supplier_ref",
    label: "Supplier number (ERP)",
    match:
      /^(leveranciers?\s*(nr|nummer|code)|crediteur(nummer)?|supplier\s*(no|number|code|id)|vendor\s*(no|number|id))$/i,
  },
  {
    key: "supplier_name",
    label: "Supplier name",
    match:
      /^(leveranciers?(\s*naam)?|naam leverancier|crediteurnaam|prd\/lev|supplier(\s*name)?|vendor(\s*name)?)$/i,
  },
  {
    key: "supplier_type",
    label: "Supplier type",
    match: /^(soort|type)\s+leverancier$|^soort$|^supplier\s*type$|^leverancierstype$/i,
  },
  { key: "contact_email", label: "Email", match: /^(e-?mail(adres)?|email address|contact e-?mail)$/i },
  { key: "country", label: "Country", match: /^(land|country)$/i },
  {
    key: "article_number",
    label: "Article number",
    match:
      /^(artikel\s*(nr|nummer|code)|art\.?\s*nr\.?(\s*ef)?|item\s*(no|number|code)|article\s*(no|number|code)|sku)$/i,
  },
  {
    key: "article_name",
    label: "Article name",
    match:
      /^(artikel(omschrijving|naam)?|omschrijving|description|item(\s*name)?|article(\s*name)?|product(naam)?)$/i,
  },
  {
    key: "product_group",
    label: "Product group (code or name)",
    match: /^(productgroep(\s*code)?|product\s*group(\s*code)?|groep)$/i,
  },
  {
    key: "product_type",
    label: "Product type (trade, private label, processing)",
    match: /^(type|product\s*type|producttype|soort artikel)$/i,
  },
  {
    key: "shelf_life_days",
    label: "Shelf life (days)",
    match: /^(tht(\s*dagen)?|houdbaarheid(\s*\(?dagen\)?)?|shelf\s*life(\s*days)?)$/i,
  },
  { key: "ph", label: "pH", match: /^ph$/i },
  { key: "aw", label: "aw", match: /^a\s*w$/i },
  { key: "ean", label: "EAN", match: /^(ean(\s*code)?|gtin|barcode)$/i },
  {
    key: "discontinued",
    label: "No longer delivered",
    match: /^(vervallen|discontinued|inactief|inactive|niet meer leverbaar)$/i,
  },
];

export type Mapping = Partial<Record<ImportTarget, number>>;

/** Which column holds what, from the header names. Each column is used once. */
export function guessMapping(headers: string[]): Mapping {
  const out: Mapping = {};
  const used = new Set<number>();
  for (const t of IMPORT_TARGETS) {
    const i = headers.findIndex(
      (h, idx) =>
        !used.has(idx) &&
        t.match.test(
          String(h ?? "")
            .trim()
            .replace(/_+/g, " "),
        ),
    );
    if (i >= 0) {
      out[t.key] = i;
      used.add(i);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Recognising names (from Jan's koppelen.ts)
// ---------------------------------------------------------------------------

export function normName(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A supplier's name without its legal form, to recognise the same supplier. */
export function supplierKey(s: string) {
  return normName(s)
    .replace(
      /\b(b ?v|n ?v|bvba|gmbh|co kg|kg|ltd|limited|s ?a|s ?r ?l|sas|spa|ag|inc|llc|vof|holding)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

const PRODUCT_TYPES: Record<string, SupplierArticle["product_type"]> = {
  pl: "private_label",
  "private label": "private_label",
  privatelabel: "private_label",
  handel: "trade",
  handelsproduct: "trade",
  trade: "trade",
  bewerking: "processing",
  "verdere bewerking": "processing",
  processing: "processing",
};

const num = (v: string) => {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const yes = (v: string) => /^(ja|yes|j|y|x|1|true|waar)$/i.test(v.trim());

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

export interface PlannedSupplier {
  /** Existing supplier id, or a temporary key for a new one. */
  ref: string;
  isNew: boolean;
  name: string;
  external_ref: string | null;
  /** All types named in the supplier's rows. */
  supplier_types: string[];
  contact_email: string | null;
  country: string | null;
  /** High risk when a row of the list marks it (red text, see colour rules). New suppliers only. */
  highRisk?: boolean;
  /** Fields of an existing supplier that the list fills in (only where empty). */
  fill: Partial<Pick<Supplier, "external_ref" | "supplier_types" | "contact_email" | "country">>;
}

export interface PlannedArticle {
  supplierRef: string;
  existingId: string | null;
  /** The type in the article's own row, when the supplier has it. */
  supplier_type: string | null;
  article_number: string;
  name: string;
  product_group_id: string | null;
  product_type: SupplierArticle["product_type"];
  category: SupplierArticle["category"];
  shelf_life_days: number | null;
  ph: number | null;
  aw: number | null;
  ean: string | null;
  discontinued: boolean;
  changed: boolean;
}

export interface ImportPlan {
  suppliers: PlannedSupplier[];
  articles: PlannedArticle[];
  /** Supplier × product group pairs to link (from the articles). */
  links: { supplierRef: string; product_group_id: string }[];
  /** message: an English source text (shown through tr); detail: the value from the file. */
  errors: { row: number; message: string; detail?: string }[];
}

export function planImport(
  rows: string[][],
  mapping: Mapping,
  existing: {
    suppliers: Supplier[];
    articles: SupplierArticle[];
    groups: ProductGroup[];
    types: SupplierType[];
    links: { supplier_id: string; product_group_id: string }[];
  },
  /** Per row (same index as rows): category from the cell colour, and a high-risk mark. */
  extras: { category?: (SupplierArticle["category"] | undefined)[]; highRisk?: boolean[] } = {},
): ImportPlan {
  const cell = (r: string[], k: ImportTarget) =>
    mapping[k] === undefined ? "" : String(r[mapping[k]!] ?? "").trim();
  const plan: ImportPlan = { suppliers: [], articles: [], links: [], errors: [] };
  const byRef = new Map(
    existing.suppliers.filter((s) => s.external_ref).map((s) => [s.external_ref!.toLowerCase(), s]),
  );
  const byName = new Map(existing.suppliers.map((s) => [supplierKey(s.name), s]));
  const planned = new Map<string, PlannedSupplier>();
  const articleNumbers = new Map(existing.articles.map((a) => [a.article_number.toLowerCase(), a]));
  const seenArticles = new Set<string>();
  const groupOf = (v: string) => {
    if (!v) return null;
    const n = normName(v);
    return (
      existing.groups.find((g) => !g.archived_at && g.code.toLowerCase() === v.toLowerCase()) ??
      existing.groups.find((g) => !g.archived_at && normName(g.name) === n) ??
      null
    );
  };
  // One type, or several separated by a semicolon (names contain commas). Undefined: a type is unknown.
  const typesOf = (v: string): string[] | undefined => {
    const keys = v
      .split(";")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => existing.types.find((t) => t.key === x || normName(t.name) === normName(x))?.key);
    return keys.every((k) => k !== undefined) ? [...new Set(keys as string[])] : undefined;
  };

  rows.forEach((r, i) => {
    const line = i + 2; // the header is line 1
    if (r.every((c) => !String(c ?? "").trim())) return;
    const ref = cell(r, "supplier_ref");
    const name = cell(r, "supplier_name");
    if (!ref && !name) return plan.errors.push({ row: line, message: "No supplier number or name" });
    const rowTypes = typesOf(cell(r, "supplier_type"));
    if (!rowTypes)
      return plan.errors.push({
        row: line,
        message: "Unknown supplier type",
        detail: cell(r, "supplier_type"),
      });

    // The supplier: by number, then by name without legal form; otherwise new.
    const found = (ref && byRef.get(ref.toLowerCase())) || (name && byName.get(supplierKey(name))) || null;
    const key = found ? `id:${found.id}` : ref ? `ref:${ref.toLowerCase()}` : `name:${supplierKey(name)}`;
    let s = planned.get(key);
    if (!s) {
      // Email in lower case and only when it is an address; the country by its Dutch name when we know it.
      const rawEmail = cell(r, "contact_email");
      const email = isEmail(rawEmail) ? normalizeEmail(rawEmail) : null;
      if (rawEmail && !email)
        plan.errors.push({
          row: line,
          message: "Email address not valid; imported without it",
          detail: rawEmail,
        });
      const country = normalizeCountry(cell(r, "country"));
      s = found
        ? {
            ref: found.id,
            isNew: false,
            name: found.name,
            external_ref: found.external_ref ?? null,
            supplier_types: found.supplier_types ?? [],
            contact_email: found.contact_email ?? null,
            country: found.country ?? null,
            fill: {
              ...(ref && !found.external_ref ? { external_ref: ref } : {}),
              ...(email && !found.contact_email ? { contact_email: email } : {}),
              ...(country && !found.country ? { country } : {}),
            },
          }
        : {
            ref: key,
            isNew: true,
            name: name || ref,
            external_ref: ref || null,
            supplier_types: [],
            contact_email: email,
            country,
            fill: {},
          };
      planned.set(key, s);
    }
    // A supplier with several types: its rows name them, one per article. An existing choice stays as it is.
    if (rowTypes.length && (s.isNew || !found?.supplier_types?.length)) {
      s.supplier_types = [...new Set([...s.supplier_types, ...rowTypes])];
      if (!s.isNew) s.fill.supplier_types = s.supplier_types;
    }
    if (s.isNew && extras.highRisk?.[i]) s.highRisk = true;

    // The article, when the row has one.
    const number = cell(r, "article_number");
    if (!number) return;
    if (seenArticles.has(number.toLowerCase()))
      return plan.errors.push({ row: line, message: "Article number appears twice", detail: number });
    seenArticles.add(number.toLowerCase());
    const article = articleNumbers.get(number.toLowerCase()) ?? null;
    if (article && !s.isNew && article.supplier_id !== s.ref)
      return plan.errors.push({
        row: line,
        message: "Article number belongs to another supplier",
        detail: number,
      });
    const groupText = cell(r, "product_group");
    const group = groupOf(groupText);
    if (groupText && !group)
      return plan.errors.push({ row: line, message: "Unknown product group", detail: groupText });
    const typeText = cell(r, "product_type");
    const productType = typeText ? (PRODUCT_TYPES[normName(typeText)] ?? undefined) : null;
    if (productType === undefined)
      return plan.errors.push({ row: line, message: "Unknown product type", detail: typeText });
    const [tht, ph, aw] = [num(cell(r, "shelf_life_days")), num(cell(r, "ph")), num(cell(r, "aw"))];
    if ([tht, ph, aw].some((v) => Number.isNaN(v)))
      return plan.errors.push({ row: line, message: "Shelf life, pH or aw is not a number" });
    if ((ph !== null && (ph < 0 || ph > 14)) || (aw !== null && (aw < 0 || aw > 1)))
      return plan.errors.push({ row: line, message: "pH must be 0 to 14 and aw 0 to 1" });
    const next: PlannedArticle = {
      supplierRef: s.ref,
      existingId: article?.id ?? null,
      supplier_type:
        rowTypes.length === 1 && s.supplier_types.includes(rowTypes[0])
          ? rowTypes[0]
          : (article?.supplier_type ?? null),
      article_number: article?.article_number ?? number,
      name: cell(r, "article_name") || article?.name || number,
      product_group_id: group?.id ?? article?.product_group_id ?? null,
      product_type: productType ?? article?.product_type ?? null,
      category: extras.category?.[i] ?? article?.category ?? null,
      shelf_life_days: tht === null ? (article?.shelf_life_days ?? null) : Math.round(tht),
      ph: ph ?? article?.ph ?? null,
      aw: aw ?? article?.aw ?? null,
      ean: cell(r, "ean") || article?.ean || null,
      discontinued:
        mapping.discontinued === undefined ? (article?.discontinued ?? false) : yes(cell(r, "discontinued")),
      changed: false,
    };
    next.changed =
      !article ||
      (
        [
          "name",
          "supplier_type",
          "product_group_id",
          "product_type",
          "shelf_life_days",
          "ph",
          "aw",
          "ean",
          "discontinued",
        ] as const
      ).some((k) => String(next[k] ?? "") !== String(article[k] ?? ""));
    plan.articles.push(next);
    if (next.product_group_id) {
      const linked =
        !s.isNew &&
        existing.links.some((l) => l.supplier_id === s!.ref && l.product_group_id === next.product_group_id);
      if (
        !linked &&
        !plan.links.some((l) => l.supplierRef === s!.ref && l.product_group_id === next.product_group_id)
      )
        plan.links.push({ supplierRef: s.ref, product_group_id: next.product_group_id });
    }
  });
  plan.suppliers = [...planned.values()];
  return plan;
}

/** Reads a CSV text (semicolon or comma, quotes) into rows; the first row holds the column names. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const first = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = first.split(";").length >= first.split(",").length ? ";" : ",";
  const out: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    out.push(row);
  }
  return out.filter((r) => r.some((x) => x.trim() !== ""));
}

export interface ImportWriter {
  insert: (
    table: "suppliers" | "supplier_articles" | "supplier_product_groups",
    row: Record<string, unknown>,
  ) => Promise<{ id: string }>;
  update: (
    table: "suppliers" | "supplier_articles",
    id: string,
    patch: Record<string, unknown>,
  ) => Promise<void>;
}

/**
 * Writes a plan: new suppliers (approved under conditions, medium risk), empty fields of existing ones,
 * changed and new articles, and new product group links. Used by the wizard and by /api/v1/articles.
 */
export async function applyImportPlan(
  plan: ImportPlan,
  types: Pick<SupplierType, "key" | "kind">[],
  w: ImportWriter,
): Promise<{ suppliers: number; articles: number; links: number }> {
  const ids = new Map<string, string>();
  for (const s of plan.suppliers) {
    if (s.isNew) {
      const row = await w.insert("suppliers", {
        name: s.name,
        external_ref: s.external_ref,
        supplier_types: s.supplier_types,
        contact_email: s.contact_email,
        country: s.country,
        kind: kindForTypes(s.supplier_types, types) ?? "Raw material",
        status: "conditional",
        risk: s.highRisk ? "high" : "medium",
      });
      ids.set(s.ref, row.id);
    } else {
      ids.set(s.ref, s.ref);
      if (Object.keys(s.fill).length) await w.update("suppliers", s.ref, s.fill);
    }
  }
  let articles = 0;
  for (const a of plan.articles) {
    if (!a.changed) continue;
    articles++;
    const values = {
      name: a.name,
      supplier_type: a.supplier_type,
      product_group_id: a.product_group_id,
      product_type: a.product_type,
      category: a.category,
      shelf_life_days: a.shelf_life_days,
      ph: a.ph,
      aw: a.aw,
      ean: a.ean,
      discontinued: a.discontinued,
    };
    if (a.existingId) await w.update("supplier_articles", a.existingId, values);
    else
      await w.insert("supplier_articles", {
        ...values,
        supplier_id: ids.get(a.supplierRef)!,
        article_number: a.article_number,
      });
  }
  for (const l of plan.links)
    await w.insert("supplier_product_groups", {
      supplier_id: ids.get(l.supplierRef)!,
      product_group_id: l.product_group_id,
    });
  return { suppliers: plan.suppliers.filter((s) => s.isNew).length, articles, links: plan.links.length };
}

/** Field names an ERP may send to /api/v1/articles (Jan's Dutch names and the English keys). */
export const API_FIELDS: Record<string, ImportTarget> = {
  leverancier_nummer: "supplier_ref",
  leverancier_naam: "supplier_name",
  artikelnummer: "article_number",
  artikelomschrijving: "article_name",
  productgroep_code: "product_group",
  type: "product_type",
  tht_dagen: "shelf_life_days",
  ph: "ph",
  aw: "aw",
  ean: "ean",
  vervallen: "discontinued",
  ...Object.fromEntries(
    (
      [
        "supplier_ref",
        "supplier_name",
        "supplier_type",
        "contact_email",
        "country",
        "article_number",
        "article_name",
        "product_group",
        "product_type",
        "shelf_life_days",
        "ean",
        "discontinued",
      ] as ImportTarget[]
    ).map((k) => [k, k]),
  ),
};

/** JSON objects from an API call as rows and a mapping for planImport. */
export function rowsFromObjects(items: Record<string, unknown>[]): { rows: string[][]; mapping: Mapping } {
  const targets = [
    ...new Set(
      items.flatMap((o) =>
        Object.keys(o)
          .map((k) => API_FIELDS[k.toLowerCase()])
          .filter(Boolean),
      ),
    ),
  ];
  const mapping: Mapping = Object.fromEntries(targets.map((t, i) => [t, i]));
  const rows = items.map((o) => {
    const r: string[] = targets.map(() => "");
    for (const [k, v] of Object.entries(o)) {
      const t = API_FIELDS[k.toLowerCase()];
      if (t && v !== null && v !== undefined)
        r[mapping[t]!] = typeof v === "boolean" ? (v ? "yes" : "no") : String(v);
    }
    return r;
  });
  return { rows, mapping };
}

/** Error messages of planImport, English source texts shown through tr(). */
export const IMPORT_ERRORS = [
  "No supplier number or name",
  "Unknown supplier type",
  "Article number appears twice",
  "Article number belongs to another supplier",
  "Unknown product group",
  "Unknown product type",
  "Shelf life, pH or aw is not a number",
  "pH must be 0 to 14 and aw 0 to 1",
  "Email address not valid; imported without it",
];

export type ArticleCategory = NonNullable<SupplierArticle["category"]>;

/**
 * A first guess of the category from a cell colour, as in Jan Posthumus' import: blue chilled, green packaging,
 * red or orange ambient, (almost) white cleaning. Grey, yellow and purple stay unknown. QA can change each colour.
 */
export function categoryFromColour(hex: string | null): ArticleCategory | null {
  if (!hex || !/^[0-9A-F]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  if (l > 0.92 && s < 0.5) return "cleaning";
  if (s < 0.15) return null;
  if (h >= 165 && h < 265) return "chilled";
  if (h >= 70 && h < 165) return "packaging";
  if (h < 45 || h >= 315) return "ambient";
  return null;
}

/** Red text (as Jan's list marks high-risk suppliers). */
export function isRed(hex: string | null): boolean {
  if (!hex || !/^[0-9A-F]{6}$/i.test(hex)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r >= 180 && g <= 90 && b <= 90;
}
