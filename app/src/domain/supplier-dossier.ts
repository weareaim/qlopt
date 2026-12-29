// The documents of a supplier: what is asked, what is there, what is missing, and whether the supplier may deliver.
// Rules from Jan Posthumus' supplier app (lib/documenten.ts docState, server/documents.ts alternatives).
// Pure functions only, so the screen, goods in and the agent use the same outcome, and they are tested.
import { specConditions } from "./forms/standard";
import type { FormData } from "./forms/engine";
import type {
  ISODate,
  Supplier,
  SupplierArticle,
  SupplierDocument,
  SupplierDocumentType,
  SupplierType,
} from "./types";

export type DocState = "missing" | "rejected" | "in_review" | "expired" | "expiring" | "valid";

/** A document expiring within this many days needs a new version. */
export const EXPIRING_DAYS = 91;

const addDays = (iso: ISODate, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * State of one document from all its versions, on a date (today, or the date of a delivery).
 * The newest version decides whether something waits for review or was rejected;
 * the newest approved version decides the validity.
 */
export function docState(
  versions: Pick<SupplierDocument, "version" | "status" | "valid_until">[],
  on: ISODate,
): { state: DocState; todo: boolean } {
  if (!versions.length) return { state: "missing", todo: true };
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  const latest = sorted[0];
  // Waiting for review is not a task for the supplier: QA assesses it.
  if (latest.status === "submitted") return { state: "in_review", todo: false };
  if (latest.status === "rejected") return { state: "rejected", todo: true };
  const until = latest.valid_until;
  if (until && until < on) return { state: "expired", todo: true };
  if (until && until < addDays(on, EXPIRING_DAYS)) return { state: "expiring", todo: true };
  return { state: "valid", todo: false };
}

/** Whether the document counted as valid on that date (for goods in): an approved version valid then. */
export function validOn(
  versions: Pick<SupplierDocument, "status" | "valid_until" | "reviewed_at">[],
  on: ISODate,
) {
  return versions.some(
    (v) =>
      v.status === "approved" &&
      (!v.valid_until || v.valid_until >= on) &&
      (!v.reviewed_at || v.reviewed_at.slice(0, 10) <= on),
  );
}

export interface DocSlot {
  type: SupplierDocumentType;
  article: SupplierArticle | null;
  versions: SupplierDocument[];
  state: DocState;
  latest: SupplierDocument | null;
  /** Something to do: missing, expired, expiring or rejected, and asked. */
  todo: boolean;
  required: boolean;
  /** The supplier types this document is asked for (of this supplier, or of this article). */
  askedFor: string[];
  /** Another document of the same "one of" group already covers it. */
  coveredBy: string | null;
}

export interface Dossier {
  supplierSlots: DocSlot[];
  /** needsType: the supplier has several types and it is not known to which one this article belongs. */
  articleSlots: { article: SupplierArticle; slots: DocSlot[]; needsType: boolean }[];
  /** Open tasks; an uncovered "one of" group counts once. */
  tasks: DocSlot[];
  toReview: DocSlot[];
}

/** Document types asked of a supplier of these types together, each once. */
export function typesFor(types: SupplierDocumentType[], supplierTypes: string[] | null | undefined) {
  return types
    .filter((t) => t.active && t.supplier_types.some((k) => supplierTypes?.includes(k)))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

/** The supplier's types that ask documents per article. */
const typesWithArticles = (types: SupplierDocumentType[], supplierTypes: string[]) =>
  supplierTypes.filter((k) =>
    types.some((t) => t.active && t.scope === "article" && t.supplier_types.includes(k)),
  );

/**
 * The supplier type an article belongs to: the one chosen, or the only one it can be. Null when it cannot
 * be told (needsType) or when none of the supplier's types asks documents per article.
 */
export function articleTypeOf(
  supplier: Pick<Supplier, "supplier_types">,
  article: Pick<SupplierArticle, "supplier_type">,
  types: SupplierDocumentType[],
): { type: string | null; needsType: boolean } {
  const own = supplier.supplier_types ?? [];
  if (article.supplier_type && own.includes(article.supplier_type))
    return { type: article.supplier_type, needsType: false };
  const possible = typesWithArticles(types, own);
  return { type: possible.length === 1 ? possible[0] : null, needsType: possible.length > 1 };
}

/** The supplier types to choose from for an article: goods, and services that ask documents per article. */
export function articleTypeChoices(
  supplier: Pick<Supplier, "supplier_types">,
  supplierTypes: Pick<SupplierType, "key" | "kind">[],
  types: SupplierDocumentType[],
): string[] {
  const own = supplier.supplier_types ?? [];
  const possible = typesWithArticles(types, own);
  return own.filter((k) => possible.includes(k) || supplierTypes.find((t) => t.key === k)?.kind === "goods");
}

/**
 * When a supplier with one type gets more types, its articles stay with the type they had: the type to set,
 * or null (the same as the database trigger supplier_types_changed; demo mode has no database).
 */
export function keepArticleType(
  before: string[],
  after: string[],
  supplierTypes: Pick<SupplierType, "key" | "kind">[],
): string | null {
  const [was] = before;
  return before.length === 1 &&
    after.length > 1 &&
    after.includes(was) &&
    supplierTypes.find((t) => t.key === was)?.kind === "goods"
    ? was
    : null;
}

/** States that satisfy a "one of" group (a version waiting for review counts: QA is assessing it). */
const SATISFIES: DocState[] = ["valid", "expiring", "in_review"];

/**
 * One document of a "one of" group covers the others. With several supplier types it only covers a document
 * for the types it is asked for itself: a transport agreement does not replace the GFSI certificate for raw
 * materials. An earlier approved document that is no longer asked (askedFor empty) covers all.
 */
function applyAlternatives(slots: DocSlot[]) {
  const groups = new Map<string, DocSlot[]>();
  for (const s of slots)
    if (s.type.alt_group) groups.set(s.type.alt_group, [...(groups.get(s.type.alt_group) ?? []), s]);
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const ok = members.filter((m) => SATISFIES.includes(m.state));
    for (const m of members) {
      if (!["missing", "expired", "rejected"].includes(m.state)) continue;
      const by = m.askedFor.map((k) => ok.find((o) => !o.askedFor.length || o.askedFor.includes(k)));
      if (by.length && by.every(Boolean)) {
        m.todo = false;
        m.coveredBy = by[0]!.type.name;
      }
    }
  }
  return slots;
}

function countTasks(slots: DocSlot[]) {
  const seen = new Set<string>();
  return slots.filter((s) => {
    if (!s.todo) return false;
    if (!s.type.alt_group) return true;
    // Once per group and supplier type: one document may serve several types.
    const keys = s.askedFor.map((k) => `${s.type.alt_group}:${s.article?.id ?? ""}:${k}`);
    const open = keys.some((k) => !seen.has(k));
    for (const k of keys) seen.add(k);
    return open;
  });
}

/**
 * Answers in the latest supplier specification filled in online that make extra documents required
 * (required_when), for example the GFSI audit report when the supplier controls hazards through it.
 */
function conditionsFrom(
  types: SupplierDocumentType[],
  documents: SupplierDocument[],
): Record<string, boolean> {
  const specKeys = types.filter((t) => t.form === "supplier_specification").map((t) => t.key);
  const spec = documents
    .filter((d) => specKeys.includes(d.type_key) && d.form_data && d.status !== "rejected")
    .sort((a, b) => b.version - a.version)[0];
  return spec ? specConditions(spec.form_data as FormData) : {};
}

const requiredHere = (type: SupplierDocumentType, conditions: Record<string, boolean>) =>
  type.required || Boolean(type.required_when && conditions[type.required_when]);

/** required_when of the shelf-life study: follows from the Listeria decision tree of the article. */
export const LISTERIA_STUDY = "listeria_study";

/**
 * An alternative or a Listeria study that depends on an answer is only shown once the answer says so, or when
 * it was delivered.
 */
const shown = (s: DocSlot) =>
  s.required ||
  s.versions.length > 0 ||
  !s.type.required_when ||
  (!s.type.alt_group && s.type.required_when !== LISTERIA_STUDY);

/**
 * Whether an open task stops deliveries. Expiring documents do not yet; the Listeria study never does: without
 * it the product may be sold when Listeria is not detected in 25 g (Regulation 2073/2005, category 1.2).
 */
export const stopsDelivery = (t: DocSlot) =>
  t.state !== "expiring" && t.type.required_when !== LISTERIA_STUDY;

export function buildDossier(
  supplier: Pick<Supplier, "id" | "supplier_types">,
  types: SupplierDocumentType[],
  articles: SupplierArticle[],
  documents: SupplierDocument[],
  on: ISODate,
  /** Articles that need a Listeria shelf-life study (studyArticles in listeria.ts). */
  studyFor: string[] = [],
): Dossier {
  const own = supplier.supplier_types ?? [];
  const asked = typesFor(types, own);
  const mine = documents.filter((d) => d.supplier_id === supplier.id);
  const conditions = conditionsFrom(asked, mine);
  const slot = (type: SupplierDocumentType, article: SupplierArticle | null, of: string[]): DocSlot => {
    const versions = mine
      .filter((d) => d.type_key === type.key && (d.article_id ?? null) === (article?.id ?? null))
      .sort((a, b) => b.version - a.version);
    const s = docState(versions, on);
    const required = requiredHere(type, {
      ...conditions,
      [LISTERIA_STUDY]: article !== null && studyFor.includes(article.id),
    });
    return {
      type,
      article,
      versions,
      state: s.state,
      latest: versions[0] ?? null,
      // An optional document only becomes a task once something was uploaded for it.
      todo: s.todo && (required || versions.length > 0),
      required,
      askedFor: of.filter((k) => type.supplier_types.includes(k)),
      coveredBy: null,
    };
  };
  const askedSlots = asked
    .filter((t) => t.scope === "supplier")
    .map((t) => slot(t, null, own))
    .filter(shown);
  // An approved alternative that is no longer asked of this type of supplier (such as an earlier supplier
  // audit) keeps covering its group until it expires, but no new version is asked.
  const groups = new Set(askedSlots.map((s) => s.type.alt_group).filter(Boolean));
  const earlierSlots = types
    .filter((t) => t.active && t.scope === "supplier" && groups.has(t.alt_group) && !asked.includes(t))
    .map((t) => ({ ...slot(t, null, own), todo: false, required: false }))
    .filter((s) => s.state === "valid" || s.state === "expiring");
  const supplierSlots = applyAlternatives(
    [...askedSlots, ...earlierSlots].sort((a, b) => a.type.sort - b.type.sort),
  );
  const articleTypes = asked.filter((t) => t.scope === "article");
  const articleSlots = articles
    .filter((a) => a.supplier_id === supplier.id && !a.discontinued)
    .sort((a, b) => a.article_number.localeCompare(b.article_number))
    .map((article) => {
      // An article is only asked the documents of its own type (no PPWR declaration for a raw material).
      const { type, needsType } = articleTypeOf(supplier, article, types);
      const of = type ? [type] : [];
      return {
        article,
        needsType,
        slots: applyAlternatives(
          typesFor(articleTypes, of)
            .map((t) => slot(t, article, of))
            .filter(shown),
        ),
      };
    });
  const all = [...supplierSlots, ...articleSlots.flatMap((a) => a.slots)];
  return {
    supplierSlots,
    articleSlots,
    tasks: countTasks(all),
    toReview: all.filter((s) => s.state === "in_review"),
  };
}

/** Whether this document type is asked for this article. */
export const askedOfArticle = (dossier: Dossier, typeKey: string, articleId: string) =>
  dossier.articleSlots.some((a) => a.article.id === articleId && a.slots.some((s) => s.type.key === typeKey));

export type DeliveryVerdict = { ok: boolean; reasons: string[] };

/**
 * Whether the supplier may deliver: not blocked or inactive, approved (or allowed provisionally with a reason),
 * and no required document missing, expired or rejected. Expiring documents do not stop deliveries yet.
 * Reasons are English source texts, shown through tr().
 */
export function mayDeliver(
  supplier: Pick<Supplier, "status" | "inactive" | "exception_reason">,
  dossier: Dossier,
): DeliveryVerdict {
  const reasons: string[] = [];
  if (supplier.inactive) reasons.push("Supplier is inactive");
  if (supplier.status === "blocked") reasons.push("Supplier is blocked");
  if (supplier.status === "conditional" && !supplier.exception_reason)
    reasons.push("Approved under conditions without a recorded reason");
  const blocking = dossier.tasks.filter(stopsDelivery);
  if (blocking.length) reasons.push("Required documents missing, expired or rejected");
  // Without its type we do not know which documents an article needs.
  if (dossier.articleSlots.some((a) => a.needsType)) reasons.push("Articles without a supplier type");
  return { ok: reasons.length === 0, reasons };
}

/**
 * The supplier's certificate list and specification date from its approved documents
 * (the same as the database trigger supplier_document_summary; demo mode has no database).
 */
export function summaryFrom(
  supplierId: string,
  types: SupplierDocumentType[],
  documents: SupplierDocument[],
): Pick<Supplier, "certificates" | "specification_valid_until"> {
  const latest = new Map<string, SupplierDocument>();
  for (const d of documents)
    if (d.supplier_id === supplierId && d.status === "approved") {
      const k = `${d.type_key}:${d.article_id ?? ""}`;
      if (!latest.has(k) || latest.get(k)!.version < d.version) latest.set(k, d);
    }
  const certificates = [...latest.values()]
    .filter((d) => d.valid_until && types.find((t) => t.key === d.type_key)?.is_certificate)
    .map((d) => ({
      scheme: d.scheme?.trim() || types.find((t) => t.key === d.type_key)!.name,
      valid_until: d.valid_until!,
    }))
    .sort((a, b) => a.valid_until.localeCompare(b.valid_until));
  const spec = [...latest.values()]
    .filter((d) => d.type_key === "supplier_specification" && d.valid_until)
    .map((d) => d.valid_until!)
    .sort()
    .pop();
  return { certificates, specification_valid_until: spec ?? null };
}
