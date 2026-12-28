// First check by AI of a supplier's GFSI audit report (src/domain/audit-report.ts). Never import in client code.
// Runs when the supplier hands in the report or a specification with other product groups, and when QA asks for
// it. The outcome is kept in ai_extractions, linked to the document version; it never decides anything.
import { asSystem } from "./db";
import { AI_MODEL, ExtractError, aiKey, documentBlock, readStructured } from "./extract";
import {
  AUDIT_REPORT_TYPE,
  AUDIT_SCHEMA,
  auditPrompt,
  auditSubjects,
  cleanAuditCheck,
  sameSubjects,
  type AuditCheck,
  type AuditSubject,
} from "@/domain/audit-report";
import { list, val, type FormData, type HazardRow } from "@/domain/forms/engine";

const FORM = "supplier.audit_report";
/** Document versions being checked by this server process. */
const running = new Set<string>();

export interface StoredCheck {
  check: AuditCheck;
  checked_at: string;
}

export const isRunning = (documentId: string) => running.has(documentId);

export async function latestCheck(documentId: string): Promise<StoredCheck | null> {
  return asSystem(async (tx) => {
    const [r] = await tx`select "values", created_at from public.ai_extractions
      where table_name = 'supplier_documents' and row_id = ${documentId} and form = ${FORM}
      order by created_at desc limit 1`;
    return r
      ? { check: r.values as AuditCheck, checked_at: new Date(r.created_at as string).toISOString() }
      : null;
  });
}

/** The document and what to look for in it; null when it is no audit report with a file. */
async function load(documentId: string) {
  return asSystem(async (tx) => {
    const [doc] = await tx`select id, organization_id, supplier_id, file_path from public.supplier_documents
      where id = ${documentId} and type_key = ${AUDIT_REPORT_TYPE} and file_path is not null`;
    if (!doc) return null;
    const org = doc.organization_id as string;
    const sup = doc.supplier_id as string;
    const [file] = await tx`select name, mime_type, data from public.files where path = ${doc.file_path}`;
    if (!file) return null;
    // The newest answers count: a draft being filled in, or the latest specification handed in.
    const answers = await tx`select data, at from (
        select d.data, d.updated_at as at from public.form_drafts d
          join public.supplier_document_types t on t.organization_id = d.organization_id and t.key = d.type_key
          where d.supplier_id = ${sup} and t.form = 'supplier_specification'
        union all
        select d.form_data, d.created_at from public.supplier_documents d
          join public.supplier_document_types t on t.organization_id = d.organization_id and t.key = d.type_key
          where d.supplier_id = ${sup} and t.form = 'supplier_specification' and d.form_data is not null
            and d.status <> 'rejected'
      ) x order by at desc`;
    let data = answers
      .map((a) => a.data as FormData)
      .find((a) => list(a, "productgroepen").length || val(a, "overige_groep"));
    if (!data) {
      const linked =
        await tx`select product_group_id from public.supplier_product_groups where supplier_id = ${sup}`;
      data = { productgroepen: linked.map((l) => String(l.product_group_id)) };
    }
    const groups = await tx`select g.id, g.name, g.description,
        array(select a.name from public.supplier_articles a
          where a.supplier_id = ${sup} and a.product_group_id = g.id and not a.discontinued order by a.name) as articles
      from public.product_groups g where g.organization_id = ${org} and g.archived_at is null order by g.code`;
    // The same hazards the supplier accounts for in the specification (portalData).
    const hazards =
      await tx`select h.id, h.product_group_id, h.name, g.name as group_name from public.hazards h
      join public.product_groups g on g.id = h.product_group_id
      where h.organization_id = ${org} and h.archived_at is null and g.archived_at is null
        and h.relevant and h.control in ('supplier', 'both') order by g.code, h.name`;
    const register: HazardRow[] = hazards.map((h) => ({
      id: String(h.id),
      group: String(h.product_group_id),
      groupName: String(h.group_name),
      name: String(h.name),
    }));
    const subjects = auditSubjects(
      data,
      groups.map((g) => ({
        id: String(g.id),
        name: String(g.name),
        description: g.description as string | null,
        articles: g.articles as string[],
      })),
      register,
    );
    return { org, path: String(doc.file_path), file, subjects };
  });
}

/** Runs the check and keeps the outcome. Throws an ExtractError the reviewer can act on. */
export async function checkAuditReport(
  documentId: string,
  by: { id: string; name: string },
  /** Skip when the last check looked for the same raw materials and hazards. */
  onlyWhenChanged = false,
): Promise<void> {
  if (running.has(documentId)) return;
  running.add(documentId);
  try {
    const x = await load(documentId);
    if (!x) throw new ExtractError("File not found.", 404);
    if (!x.subjects.length)
      throw new ExtractError(
        "The product groups of this supplier are not known yet. Link them, or wait for the specification.",
        409,
      );
    if (onlyWhenChanged) {
      const last = await latestCheck(documentId);
      if (last && sameSubjects(last.check.lines, x.subjects)) return;
    }
    const check = await readAuditReport(x.file, x.subjects);
    await asSystem(
      (tx) => tx`insert into public.ai_extractions
        (organization_id, file_path, form, document_type, matches, reason, "values", model, table_name, row_id,
         linked_at, created_by, created_by_name)
        values (${x.org}, ${x.path}, ${FORM}, ${check.standard ?? ""}, ${check.matches}, ${check.reason},
          ${tx.json(check as never)}, ${AI_MODEL}, 'supplier_documents', ${documentId}, now(), ${by.id}, ${by.name})`,
    );
  } finally {
    running.delete(documentId);
  }
}

async function readAuditReport(file: Record<string, unknown>, subjects: AuditSubject[]): Promise<AuditCheck> {
  const block = await documentBlock(
    String(file.name),
    (file.mime_type as string | null) ?? null,
    file.data as Buffer,
  );
  // One line per subject, with quotes: room for a long list.
  const raw = await readStructured(block, auditPrompt(subjects), AUDIT_SCHEMA, "audit report", {
    maxTokens: 32000,
    effort: "medium",
  });
  return cleanAuditCheck(raw, subjects);
}

/**
 * After the supplier handed in a report or a specification: checks the newest report in the background, so the
 * outcome is ready for the reviewer. A failure is only logged; the reviewer can start the check again.
 */
export function checkInBackground(supplierId: string, by: { id: string; name: string }): void {
  if (!aiKey()) return;
  void (async () => {
    const [doc] = await asSystem(
      (tx) => tx`select id from public.supplier_documents where supplier_id = ${supplierId}
        and type_key = ${AUDIT_REPORT_TYPE} and file_path is not null and status = 'submitted'
        order by version desc limit 1`,
    );
    if (!doc) return;
    const { braked, AI_PER_HOUR, HOUR } = await import("./brake");
    if (braked("ai", by.id, AI_PER_HOUR, HOUR)) return;
    await checkAuditReport(String(doc.id), by, true);
  })().catch((e) => console.error("[audit-report]", e instanceof Error ? e.message : String(e)));
}
