// Reading a whole dossier at once: a zip (folders per document kind or per article) or several loose files.
// From Jan Posthumus' dossier.ts. The app proposes a document type and an article per file; the person checks
// and confirms, and only then every file becomes a version that waits for review. Pure functions only.
import type { SupplierArticle, SupplierDocumentType } from "./types";

export const MAX_DOSSIER_FILES = 200;
export const MAX_DOSSIER_BYTES = 200 * 1024 * 1024;

/** System files and temporary Office files are skipped. */
export const IGNORED = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)|(^|\/)~\$/i;

export interface DossierEntry {
  index: number;
  path: string;
  name: string;
  folders: string[];
  size: number;
}

export const entryOf = (index: number, path: string, size: number): DossierEntry => {
  const parts = path.split("/").filter(Boolean);
  return { index, path, name: parts.at(-1) ?? path, folders: parts.slice(0, -1), size };
};

/** Folder or file name to document types of the standard set; the first one asked of this supplier wins. */
const RULES: [RegExp, string[]][] = [
  [/\bppwr\b/, ["ppwr_doc"]],
  [/conformiteit|conformity|\beu[- ]?doc\b/, ["ppwr_doc", "conformity_declaration"]],
  [/\bb03\b|eisen onmiddellijke|packaging requirements/, ["packaging_requirements"]],
  [/^doc$|\bdoc\b|declaration of compliance|food ?grade/, ["food_grade_doc"]],
  [/ontwerp|tekening|drawing|artwork/, ["design_drawing"]],
  [/\bpfas\b/, ["pfas_results"]],
  [/risicosto|risk|svhc|substances of concern/, ["substances_of_concern"]],
  [/\bsds\b|\bmsds\b|veiligheidsinformatie|safety data/, ["safety_data_sheet", "pest_sds"]],
  [/productinformatie|product information/, ["product_information_sheet"]],
  [
    /specificati|\bspec\b|specification|datasheet|data sheet/,
    ["packaging_specification", "product_specification", "supplier_specification"],
  ],
  [/code of conduct|gedragscode|\bcoc\b/, ["code_of_conduct"]],
  [/allergen/, ["allergen_declaration", "allergens_site"]],
  [/\bggo\b|\bgmo\b|non[- ]?gmo/, ["non_gmo"]],
  [/auditrapport|audit report/, ["gfsi_audit_report", "supplier_audit"]],
  [/certifica|\bbrc\b|\bifs\b|fssc|\biso ?22000\b/, ["gfsi_certificate"]],
  [/zelfevaluatie|self[- ]?assessment|vragenlijst|questionnaire/, ["self_assessment"]],
];

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,5}$/, "")
    .replace(/[_]+/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** The document type: deepest folder first, then higher folders, then the file name; then the type's own name. */
export function guessType(
  e: DossierEntry,
  types: Pick<SupplierDocumentType, "key" | "name">[],
): string | null {
  const allowed = new Set(types.map((t) => t.key));
  const candidates = [...e.folders].reverse().concat(e.name).map(clean);
  for (const c of candidates)
    for (const [re, keys] of RULES)
      if (re.test(c)) {
        const hit = keys.find((k) => allowed.has(k));
        if (hit) return hit;
      }
  // A type the organisation added itself: its name in a folder or file name.
  for (const c of candidates) {
    const t = types.find((x) => x.name.length > 3 && c.includes(clean(x.name)));
    if (t) return t.key;
  }
  return null;
}

/** Article number: a number at the start of the file name ("184 C300203.pdf") or of a folder ("184 Folie"). */
export function guessArticle(e: DossierEntry): { number: string; label: string } | null {
  for (const c of [e.name.replace(/\.[^.]+$/, ""), ...[...e.folders].reverse()]) {
    const m = /^(\d{2,10})(?=[\s_-]|$)/.exec(c.trim());
    if (m)
      return {
        number: m[1],
        label: c
          .trim()
          .slice(m[1].length)
          .replace(/^[\s_-]+/, ""),
      };
  }
  return null;
}

/** An article of this supplier whose number starts a file or folder name ("V-100 Bakje", "v-100_ppwr.pdf"). */
export function knownArticle<A extends Pick<SupplierArticle, "id" | "article_number">>(
  e: DossierEntry,
  own: A[],
): A | null {
  const names = [e.name.replace(/\.[^.]+$/, ""), ...[...e.folders].reverse()].map((c) =>
    c.trim().toLowerCase(),
  );
  const byLength = [...own].sort((a, b) => b.article_number.length - a.article_number.length);
  for (const c of names)
    for (const a of byLength) {
      const n = a.article_number.toLowerCase();
      if (n && c.startsWith(n) && (c.length === n.length || /[\s_-]/.test(c[n.length]))) return a;
    }
  return null;
}

export interface DossierProposal {
  index: number;
  path: string;
  name: string;
  size: number;
  typeKey: string | null;
  /** An existing article of this supplier. */
  articleId: string | null;
  /** A number that is not an article yet: QA can have it added. */
  newNumber: string | null;
  /** The number belongs to an article of another supplier. */
  conflict: string | null;
  suggestedName: string;
}

export function proposeDossier(
  entries: DossierEntry[],
  types: Pick<SupplierDocumentType, "key" | "name" | "scope">[],
  own: Pick<SupplierArticle, "id" | "article_number">[],
  otherNumbers: Set<string>,
  /** The article the upload started from, for files without a number. */
  defaultArticleId: string | null = null,
): DossierProposal[] {
  const fallback = defaultArticleId && own.some((a) => a.id === defaultArticleId) ? defaultArticleId : null;
  return entries.map((e) => {
    const typeKey = guessType(e, types);
    // A known article number of this supplier first (also "V-100"), then a number at the start of a name.
    const known = knownArticle(e, own);
    const art = known ? { number: known.article_number, label: "" } : guessArticle(e);
    const existing = known ?? (art ? own.find((a) => a.article_number === art.number) : undefined);
    const needsArticle = typeKey ? types.find((t) => t.key === typeKey)?.scope === "article" : true;
    const conflict = art && !existing && otherNumbers.has(art.number) ? art.number : null;
    return {
      index: e.index,
      path: e.path,
      name: e.name,
      size: e.size,
      typeKey,
      articleId: needsArticle ? (existing?.id ?? (art ? null : fallback)) : null,
      newNumber: needsArticle && art && !existing && !conflict ? art.number : null,
      conflict,
      suggestedName: art?.label ?? "",
    };
  });
}

/** Why a proposal cannot be saved as it is; null when it can. English source texts, shown through tr(). */
export function proposalProblem(
  p: Pick<DossierProposal, "typeKey" | "articleId" | "newNumber" | "conflict">,
  types: Pick<SupplierDocumentType, "key" | "scope">[],
  canAddArticles: boolean,
  /** Whether this document type is asked for this article (an article has one of the supplier's types). */
  askedFor: (typeKey: string, articleId: string) => boolean = () => true,
): string | null {
  if (!p.typeKey) return "Choose the document type";
  const t = types.find((x) => x.key === p.typeKey);
  if (!t) return "Choose the document type";
  if (t.scope !== "article") return null;
  if (p.articleId)
    return askedFor(p.typeKey, p.articleId) ? null : "This document is not asked for this article";
  if (p.conflict) return "This article number belongs to another supplier";
  if (p.newNumber && canAddArticles) return null;
  return "Choose the article";
}
