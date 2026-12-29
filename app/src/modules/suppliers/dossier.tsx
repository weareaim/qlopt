// The supplier's dossier: documents per type with versions, articles and the product groups it delivers.
// Rules from Jan Posthumus' supplier app (src/domain/supplier-dossier.ts); screens follow Qlopt.
import { FormAnswersSheet, formOf } from "@/modules/forms/form-answers-sheet";
import type { FormContext } from "@/modules/forms/form-fields";
import { changedFields, type FormData } from "@/domain/forms/engine";
import { chainCertificate, specificationValidUntil } from "@/domain/forms/standard";
import * as React from "react";
import { parseDecimal } from "@/components/app/form";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, FileText, Plus, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import type {
  SupplierProductGroup,
  FormSettings,
  Supplier,
  SupplierArticle,
  SupplierDocument,
  SupplierDocumentType,
  SupplierType,
} from "@/domain/types";
import {
  articleTypeChoices,
  articleTypeOf,
  askedOfArticle,
  buildDossier,
  mayDeliver,
  typesFor,
  summaryFrom,
  type DocSlot,
  type DocState,
  type Dossier,
} from "@/domain/supplier-dossier";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { isDemoMode } from "@/lib/mode";
import { EmptyState, Section } from "@/components/app/page";
import { SideBlock } from "@/components/app/detail";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill, type Tone } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { ListeriaPanel } from "./listeria-panel";
import { takePending, useOpenForDocument } from "@/app/ai-forms";
import { DossierImportSheet } from "./dossier-import-sheet";
import { AuditReportCheck } from "./audit-report-check";
import { listeriaApplies, studyArticles } from "@/domain/listeria";
import { AUDIT_REPORT_TYPE } from "@/domain/audit-report";
import { AssuranceSheet, GroupStatusLine, useGroupStatus } from "./assurance";
import { MAX_FILE_BYTES } from "@/data/repo";
import { ACCEPTED_FILES, FileView, formatBytes } from "@/modules/documents/file-view";
import { formatDate, formatDateTime, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLocale, tr, trn } from "@/lib/i18n";

export const DOC_STATE: Record<DocState, { label: () => string; tone: Tone }> = {
  missing: { label: () => tr("Missing"), tone: "bad" },
  rejected: { label: () => tr("Rejected"), tone: "bad" },
  in_review: { label: () => tr("To review"), tone: "primary" },
  expired: { label: () => tr("Expired"), tone: "bad" },
  expiring: { label: () => tr("Expires soon"), tone: "warn" },
  valid: { label: () => tr("Valid"), tone: "good" },
};

export const EXCEPTION_REASONS = {
  customer: () => tr("Prescribed by the customer"),
  agent: () => tr("Bought through an agent"),
  scarcity: () => tr("Quality, price or scarcity"),
} as const;

/** Everything a dossier needs, loaded once (also for lists of suppliers). */
export function useDossierData() {
  const types = useRows("supplier_document_types").data ?? [];
  const supplierTypes = useRows("supplier_types", { order: { column: "sort" } }).data ?? [];
  const articles = useRows("supplier_articles").data ?? [];
  const documents = useRows("supplier_documents").data ?? [];
  const answers = useRows("listeria_answers").data ?? [];
  useSupplierSetup(supplierTypes.length);
  return { types, supplierTypes, articles, documents, studyFor: studyArticles(articles, answers) };
}

/** Installs the standard set once when the organisation has none yet (server side, idempotent). */
function useSupplierSetup(count: number) {
  const { repo } = useReadySession();
  const asked = React.useRef(false);
  const types = useRows("supplier_types");
  React.useEffect(() => {
    if (asked.current || isDemoMode() || types.isLoading || count > 0) return;
    asked.current = true;
    void import("@/data/server-fns")
      .then((m) => m.ensureSupplierSetup())
      .then(() => types.refetch())
      .catch(() => undefined);
  }, [count, types, repo]);
}

export function dossierOf(
  s: Supplier,
  d: {
    types: SupplierDocumentType[];
    articles: SupplierArticle[];
    documents: SupplierDocument[];
    studyFor: string[];
  },
  on = today(),
): Dossier {
  return buildDossier(s, d.types, d.articles, d.documents, on, d.studyFor);
}

// ---------------------------------------------------------------------------
// Sections on the supplier page
// ---------------------------------------------------------------------------

export function SupplierDossier({ supplier }: { supplier: Supplier }) {
  const data = useDossierData();
  const { can } = useReadySession();
  const dossier = dossierOf(supplier, data);
  const own = supplier.supplier_types ?? [];
  const groupsAsked = data.supplierTypes.some((t) => own.includes(t.key) && t.uses_product_groups);
  const articleTypes = articleTypeChoices(supplier, data.supplierTypes, data.types);
  const nameOf = (k: string) => supplierTypeNames([k], data.supplierTypes)[0];
  const [upload, setUpload] = React.useState<{
    type: SupplierDocumentType;
    article: SupplierArticle | null;
  } | null>(null);
  const [review, setReview] = React.useState<SupplierDocument | null>(null);
  const [article, setArticle] = React.useState<SupplierArticle | "new" | null>(null);
  const [bulk, setBulk] = React.useState(false);
  // The generic upload recognised a certificate of this supplier: open the certificate document.
  useOpenForDocument("suppliers.certificate", () => {
    const type = typesFor(data.types, own).find((t) => t.is_certificate);
    if (type) setUpload({ type, article: null });
    else takePending("suppliers.certificate");
  });
  const { repo, me, actor } = useReadySession();
  const queryClient = useQueryClient();
  const editable = can("records.edit");

  if (!own.length)
    return (
      <>
        <Section title={tr("Documents")}>
          <EmptyState
            title={tr("Choose the supplier type first")}
            text={tr("The type decides which documents are asked of this supplier.")}
          />
        </Section>
        <ProductGroupsSection supplier={supplier} onlyLinked />
      </>
    );

  const slotList = (slots: DocSlot[]) => (
    <SlotList slots={slots} editable={editable} onUpload={setUpload} onReview={setReview} />
  );

  return (
    <>
      <Section
        title={tr("Documents")}
        aside={
          <span className="flex items-center gap-3">
            {dossier.tasks.length
              ? trn(dossier.tasks.length, "{n} to do", "{n} to do")
              : dossier.toReview.length
                ? trn(dossier.toReview.length, "{n} to review", "{n} to review")
                : tr("Complete")}
            {editable ? (
              <Button variant="ghost" size="sm" onClick={() => setBulk(true)}>
                {tr("Read dossier")}
              </Button>
            ) : null}
          </span>
        }
      >
        {dossier.supplierSlots.length ? (
          slotList(dossier.supplierSlots)
        ) : (
          <p className="text-[14px] text-muted">{tr("No documents are asked of this type of supplier.")}</p>
        )}
      </Section>

      <Section
        title={tr("Articles")}
        aside={
          editable ? (
            <Button variant="ghost" size="sm" onClick={() => setArticle("new")}>
              <Plus />
              {tr("Add article")}
            </Button>
          ) : null
        }
      >
        {dossier.articleSlots.length === 0 ? (
          <p className="text-[14px] text-muted">
            {tr("No articles yet. Documents per article (specification, allergens) are asked per article.")}
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {dossier.articleSlots.map(({ article: a, slots, needsType }) => (
              <div key={a.id}>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => setArticle(a)}
                    className="text-left text-[15px] font-medium enabled:hover:text-primary"
                  >
                    <span className="num text-muted">{a.article_number}</span> {a.name}
                    {articleTypes.length > 1 && !needsType ? (
                      <span className="block text-[13px] font-normal text-muted">
                        {nameOf(articleTypeOf(supplier, a, data.types).type ?? "")}
                      </span>
                    ) : null}
                  </button>
                  <span className={cn("shrink-0 text-[13px]", needsType ? "text-bad" : "text-muted")}>
                    {needsType
                      ? tr("Type missing")
                      : slots.filter((s) => s.todo).length
                        ? trn(slots.filter((s) => s.todo).length, "{n} to do", "{n} to do")
                        : tr("Complete")}
                  </span>
                </div>
                {needsType ? (
                  <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3.5 md:px-5">
                    <p className="text-[14px] text-muted">
                      {tr(
                        "This supplier has several types. Choose which one this article belongs to; then we know which documents to ask.",
                      )}
                    </p>
                    {editable ? (
                      <Button className="mt-2" variant="secondary" size="sm" onClick={() => setArticle(a)}>
                        {tr("Choose the type")}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {slots.length ? slotList(slots) : null}
              </div>
            ))}
          </div>
        )}
        <DiscontinuedArticles
          supplier={supplier}
          articles={data.articles}
          onOpen={editable ? setArticle : undefined}
        />
      </Section>

      <ProductGroupsSection supplier={supplier} onlyLinked={!groupsAsked} />

      <DossierImportSheet
        open={bulk}
        onClose={() => setBulk(false)}
        title={tr("Read dossier of {name}", { name: supplier.name })}
        types={typesFor(data.types, own)}
        articles={data.articles.filter((a) => a.supplier_id === supplier.id && !a.discontinued)}
        otherNumbers={
          new Set(data.articles.filter((a) => a.supplier_id !== supplier.id).map((a) => a.article_number))
        }
        askedFor={(key, id) => askedOfArticle(dossier, key, id)}
        writer={{
          upload: (f) => repo.uploadFile(`supplier-documents/${supplier.id}`, f),
          submit: async (v) => {
            const prev = data.documents.filter(
              (d) =>
                d.supplier_id === supplier.id &&
                d.type_key === v.type_key &&
                (d.article_id ?? null) === v.article_id,
            );
            await repo.insert(
              "supplier_documents",
              {
                ...v,
                supplier_id: supplier.id,
                status: "submitted",
                uploaded_via: "qa",
                // The database numbers versions and records who uploaded; demo mode has no database.
                version: Math.max(0, ...prev.map((d) => d.version)) + 1,
                uploaded_by: me.full_name,
              },
              actor,
            );
          },
          addArticle: async (number, name, typeKey) => {
            // The document tells the article's type when only one of the supplier's types asks for it.
            const asks = own.filter((k) =>
              data.types.find((t) => t.key === typeKey)?.supplier_types.includes(k),
            );
            const row = await repo.insert(
              "supplier_articles",
              {
                supplier_id: supplier.id,
                article_number: number,
                name,
                supplier_type: own.length > 1 && asks.length === 1 ? asks[0] : null,
              },
              actor,
            );
            return row.id;
          },
        }}
        onDone={() => void queryClient.invalidateQueries()}
      />
      <UploadSheet
        open={upload !== null}
        onOpenChange={(o) => !o && setUpload(null)}
        supplier={supplier}
        target={upload}
        documents={data.documents}
      />
      <ReviewSheet
        open={review !== null}
        onOpenChange={(o) => !o && setReview(null)}
        doc={review}
        type={data.types.find((t) => t.key === review?.type_key) ?? null}
        supplier={supplier}
        all={data}
      />
      <ArticleSheet
        open={article !== null}
        onOpenChange={(o) => !o && setArticle(null)}
        supplier={supplier}
        article={article === "new" ? null : article}
        all={data.articles}
        types={articleTypes.map((k) => [k, nameOf(k)])}
        typeOf={(a) => articleTypeOf(supplier, a, data.types).type}
      />
    </>
  );
}

/** Slots that need attention or exist on top; optional ones without versions and covered ones fold away. */
function SlotList({
  slots,
  editable,
  onUpload,
  onReview,
}: {
  slots: DocSlot[];
  editable: boolean;
  onUpload: (t: { type: SupplierDocumentType; article: SupplierArticle | null }) => void;
  onReview: (d: SupplierDocument) => void;
}) {
  const [more, setMore] = React.useState(false);
  const quiet = (s: DocSlot) => Boolean(s.coveredBy) || (!s.required && s.versions.length === 0);
  const main = slots.filter((s) => !quiet(s));
  const rest = slots.filter(quiet);
  const shown = more ? slots : main;
  const sections = [...new Set(shown.map((s) => s.type.section ?? ""))];
  return (
    <div className="mb-4 last:mb-0">
      {sections.map((sec) => (
        <div key={sec} className="mb-3 last:mb-0">
          {sec ? <h3 className="mb-2 text-[13px] font-semibold text-muted">{tr(sec)}</h3> : null}
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
            {shown
              .filter((s) => (s.type.section ?? "") === sec)
              .map((s) => (
                <SlotRow
                  key={`${s.type.key}:${s.article?.id ?? ""}`}
                  slot={s}
                  editable={editable}
                  onUpload={() => onUpload({ type: s.type, article: s.article })}
                  onReview={onReview}
                />
              ))}
          </ul>
        </div>
      ))}
      {rest.length ? (
        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          className="mt-2 inline-flex items-center gap-1 text-[13.5px] text-primary"
        >
          <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} />
          {more
            ? tr("Hide optional and covered documents")
            : trn(rest.length, "{n} optional or covered document", "{n} optional or covered documents")}
        </button>
      ) : null}
    </div>
  );
}

function SlotRow({
  slot: s,
  editable,
  onUpload,
  onReview,
}: {
  slot: DocSlot;
  editable: boolean;
  onUpload: () => void;
  onReview: (d: SupplierDocument) => void;
}) {
  const { can } = useReadySession();
  const [open, setOpen] = React.useState(false);
  const st = s.coveredBy ? { label: () => tr("Covered"), tone: "neutral" as Tone } : DOC_STATE[s.state];
  const latest = s.latest;
  const approved = s.versions.find((v) => v.status === "approved");
  const optional = !s.required && s.versions.length === 0;
  return (
    <li className="px-4 py-3.5 md:px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{tr(s.type.name)}</p>
          <p className="mt-0.5 text-[13.5px] text-muted">
            {s.coveredBy
              ? tr("Covered by: {name}", { name: tr(s.coveredBy) })
              : optional
                ? tr("Optional")
                : latest
                  ? [
                      `v${latest.version}`,
                      latest.scheme,
                      approved?.valid_until
                        ? tr("valid until {date}", { date: formatDate(approved.valid_until) })
                        : approved
                          ? tr("no expiry date")
                          : null,
                      latest.status === "rejected"
                        ? tr("rejected: {reason}", { reason: latest.review_note ?? "" })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : s.type.alt_group
                    ? tr("One of: {group}", { group: tr(s.type.alt_group) })
                    : tr("Not uploaded yet")}
          </p>
        </div>
        {!optional ? <StatusPill tone={st.tone}>{st.label()}</StatusPill> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {s.state === "in_review" && latest && can("suppliers.approve") ? (
          <Button size="sm" onClick={() => onReview(latest)}>
            {tr("Assess")}
          </Button>
        ) : null}
        {editable ? (
          <Button variant={s.todo && !s.coveredBy ? "secondary" : "quiet"} size="sm" onClick={onUpload}>
            <Upload />
            {latest ? tr("New version") : tr("Upload")}
          </Button>
        ) : null}
        {s.versions.length ? (
          <Button variant="quiet" size="sm" onClick={() => setOpen((o) => !o)}>
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
            {trn(s.versions.length, "{n} version", "{n} versions")}
          </Button>
        ) : null}
      </div>
      {open ? (
        <ol className="mt-2 flex flex-col gap-2 border-l border-line pl-3 text-[13.5px]">
          {s.versions.map((v) => (
            <li key={v.id}>
              <button type="button" className="text-left hover:text-primary" onClick={() => onReview(v)}>
                <span className="num font-medium">v{v.version}</span> {v.file_name ?? tr("Without file")} ·{" "}
                {v.status === "approved"
                  ? tr("Approved")
                  : v.status === "rejected"
                    ? tr("Rejected")
                    : tr("To review")}
                <span className="text-muted">
                  {" "}
                  · {v.uploaded_by ?? "-"}, {formatDateTime(v.created_at)}
                  {v.reviewed_by ? `; ${tr("reviewed by {name}", { name: v.reviewed_by })}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </li>
  );
}

function DiscontinuedArticles({
  supplier,
  articles,
  onOpen,
}: {
  supplier: Supplier;
  articles: SupplierArticle[];
  onOpen?: (a: SupplierArticle) => void;
}) {
  const gone = articles.filter((a) => a.supplier_id === supplier.id && a.discontinued);
  if (!gone.length) return null;
  return (
    <p className="mt-4 text-[13.5px] text-muted">
      {tr("No longer delivered:")}{" "}
      {gone.map((a, i) => (
        <React.Fragment key={a.id}>
          {i ? ", " : ""}
          <button
            type="button"
            disabled={!onOpen}
            onClick={() => onOpen?.(a)}
            className="enabled:hover:text-primary"
          >
            {a.article_number} {a.name}
          </button>
        </React.Fragment>
      ))}
      . {tr("Their documents stay in the archive.")}
    </p>
  );
}

/** onlyLinked: shown only when the supplier has linked groups (types without product groups, imports). */
function ProductGroupsSection({
  supplier,
  onlyLinked = false,
}: {
  supplier: Supplier;
  onlyLinked?: boolean;
}) {
  const { can } = useReadySession();
  const links = useRows("supplier_product_groups", { eq: { supplier_id: supplier.id } }).data ?? [];
  const groups = (useRows("product_groups", { order: { column: "name" } }).data ?? []).filter(
    (g) => !g.archived_at,
  );
  const hazards = (useRows("hazards").data ?? []).filter(
    (h) => !h.archived_at && h.relevant && h.control !== "own_process",
  );
  const { insert, remove } = useTable("supplier_product_groups");
  const [adding, setAdding] = React.useState("");
  const [assurance, setAssurance] = React.useState<SupplierProductGroup | null>(null);
  const statusOf = useGroupStatus();
  const canEdit = can("suppliers.approve");
  const linked = links
    .map((l) => ({ link: l, group: groups.find((g) => g.id === l.product_group_id) }))
    .filter((x) => x.group);
  const free = groups.filter((g) => !links.some((l) => l.product_group_id === g.id));
  if (onlyLinked && !links.length) return null;
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <Section title={tr("Product groups")} aside={tr("From the hazard analysis of raw materials")}>
      {linked.length === 0 ? (
        <p className="text-[14px] text-muted">
          {tr("No product groups linked. They decide which hazards this supplier must control.")}
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          {linked.map(({ link, group }) => {
            const own = hazards.filter((h) => h.product_group_id === group!.id);
            return (
              <li key={link.id} className="flex items-center gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px]">
                    <span className="num text-muted">{group!.code}</span> {group!.name}
                  </p>
                  <p className="text-[13.5px] text-muted">
                    {own.length
                      ? tr("To control through the supplier: {list}", {
                          list: own.map((h) => h.name).join(", "),
                        })
                      : tr("No hazards to control through the supplier")}
                  </p>
                  <GroupStatusLine status={statusOf(link)} />
                </div>
                {canEdit ? (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="quiet" size="sm" onClick={() => setAssurance(link)}>
                      {tr("Assurance")}
                    </Button>
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => void run(() => remove.mutateAsync(link.id))}
                    >
                      {tr("Remove")}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && free.length ? (
        <div className="mt-3 flex gap-2">
          <NativeSelect
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            aria-label={tr("Product group")}
          >
            <option value="">{tr("Link a product group")}</option>
            {free.map((g) => (
              <option key={g.id} value={g.id}>
                {g.code} {g.name}
              </option>
            ))}
          </NativeSelect>
          <Button
            variant="secondary"
            disabled={!adding}
            onClick={() =>
              void run(async () => {
                await insert.mutateAsync({ supplier_id: supplier.id, product_group_id: adding });
                setAdding("");
              })
            }
          >
            {tr("Link")}
          </Button>
        </div>
      ) : null}
      <AssuranceSheet
        link={assurance}
        group={groups.find((g) => g.id === assurance?.product_group_id)}
        onClose={() => setAssurance(null)}
      />
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Side block: may this supplier deliver
// ---------------------------------------------------------------------------

export function DossierSideBlock({ supplier }: { supplier: Supplier }) {
  const data = useDossierData();
  const dossier = dossierOf(supplier, data);
  const verdict = mayDeliver(supplier, dossier);
  const names = supplierTypeNames(supplier.supplier_types ?? [], data.supplierTypes);
  return (
    <SideBlock title={tr("May deliver")}>
      <div className="flex flex-col gap-2 text-[14px]">
        <StatusPill tone={verdict.ok ? "good" : "bad"} className="self-start">
          {verdict.ok ? tr("Yes") : tr("No")}
        </StatusPill>
        {verdict.reasons.map((r) => (
          <p key={r} className="text-muted">
            {tr(r)}
          </p>
        ))}
        <p className="text-muted">
          {[
            trn(dossier.tasks.length, "{n} document to do", "{n} documents to do"),
            trn(dossier.toReview.length, "{n} to review", "{n} to review"),
          ].join(" · ")}
        </p>
        {names.length ? (
          <p className="text-muted">
            {trn(names.length, "Type: {type}", "Types: {type}", { type: names.join(" · ") })}
          </p>
        ) : null}
        {supplier.exception_reason ? (
          <p className="rounded-[var(--radius-control)] bg-warn-tint/50 px-3 py-2">
            {tr("Allowed provisionally: {reason}.", {
              reason: EXCEPTION_REASONS[supplier.exception_reason](),
            })}{" "}
            {supplier.exception_note}
            <span className="block text-[13px] text-muted">
              {supplier.exception_by ?? "-"}, {formatDateTime(supplier.exception_at)}
            </span>
          </p>
        ) : null}
      </div>
    </SideBlock>
  );
}

// ---------------------------------------------------------------------------
// Upload a version
// ---------------------------------------------------------------------------

type Read = { valid_until?: string; scheme?: string; issuer?: string; extractionId?: string; kind?: string };

function UploadSheet({
  open,
  onOpenChange,
  supplier,
  target,
  documents,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  supplier: Supplier;
  target: { type: SupplierDocumentType; article: SupplierArticle | null } | null;
  documents: SupplierDocument[];
}) {
  const { repo, me } = useReadySession();
  const { insert } = useTable("supplier_documents");
  const [file, setFile] = React.useState<{
    path: string;
    name: string;
    size: number;
    mime: string | null;
  } | null>(null);
  const [v, setV] = React.useState({ valid_until: "", scheme: "", issuer: "", note: "" });
  const [read, setRead] = React.useState<Read | null>(null);
  const [busy, setBusy] = React.useState<null | "upload" | "read" | "save">(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setFile(null);
      setV({ valid_until: "", scheme: "", issuer: "", note: "" });
      setRead(null);
      setError(null);
      // A certificate from the generic upload: the file is already uploaded, read it here.
      const doc = target?.type.is_certificate ? takePending("suppliers.certificate") : null;
      if (doc) void readStored(doc.path, doc.fileName, 0, null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!target) return null;
  const t = target.type;

  async function readStored(path: string, name: string, size: number, mime: string | null) {
    setFile({ path, name, size, mime });
    if (isDemoMode()) return;
    setBusy("read");
    try {
      const r = await readDocument(path, target!.type);
      if (r) {
        setRead(r);
        setV((x) => ({
          ...x,
          valid_until: r.valid_until ?? x.valid_until,
          scheme: r.scheme ?? x.scheme,
          issuer: r.issuer ?? x.issuer,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  const choose = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES)
      return setError(tr("This file is larger than 25 MB. Choose a smaller file or a compressed PDF."));
    setError(null);
    setBusy("upload");
    try {
      const path = await repo.uploadFile(`supplier-documents/${supplier.id}`, f);
      setBusy(null);
      await readStored(path, f.name, f.size, f.type || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  };

  const save = async () => {
    if (!file) return setError(tr("Choose a file first."));
    setBusy("save");
    try {
      const prev = documents.filter(
        (d) =>
          d.supplier_id === supplier.id &&
          d.type_key === t.key &&
          (d.article_id ?? null) === (target.article?.id ?? null),
      );
      const row = await insert.mutateAsync({
        supplier_id: supplier.id,
        article_id: target.article?.id ?? null,
        type_key: t.key,
        file_path: file.path,
        file_name: file.name,
        mime_type: file.mime,
        size: file.size,
        valid_until: v.valid_until || null,
        scheme: v.scheme.trim() || null,
        issuer: v.issuer.trim() || null,
        note: v.note.trim() || null,
        status: "submitted",
        uploaded_via: "qa",
        // The database numbers versions and records who uploaded; demo mode has no database.
        version: Math.max(0, ...prev.map((d) => d.version)) + 1,
        uploaded_by: me?.full_name ?? null,
      });
      if (read?.extractionId)
        void fetch("/api/extract", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: read.extractionId, table: "supplier_documents", rowId: row.id }),
        }).catch(() => undefined);
      toast.success(tr("Version {n} uploaded; it waits for review.", { n: row.version }));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr(t.name)}
      description={[
        supplier.name,
        target.article ? `${target.article.article_number} ${target.article.name}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy !== null || !file} onClick={() => void save()}>
            {busy === "save" ? tr("Saving…") : tr("Upload for review")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {t.description ? <p className="text-[14px] text-muted">{tr(t.description)}</p> : null}
        {file ? (
          <div className="flex flex-wrap items-center gap-2 text-[14px]">
            <FileText className="size-4 text-primary" />
            <span>{file.name}</span>
            <span className="text-muted">{formatBytes(file.size)}</span>
            <label className="ml-auto cursor-pointer text-[13.5px] font-medium text-primary hover:underline">
              {tr("Choose another file")}
              <input
                type="file"
                accept={ACCEPTED_FILES}
                className="hidden"
                onChange={(e) => {
                  setRead(null);
                  setFile(null);
                  void choose(e.target.files?.[0]);
                }}
              />
            </label>
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-panel)] border border-dashed border-line-strong px-6 py-8 text-center hover:border-primary/50">
            <Upload className="size-5 text-primary" />
            <span className="text-[15px] font-medium">
              {busy === "upload" ? tr("Uploading…") : tr("Choose a file")}
            </span>
            <span className="text-[13px] text-muted">{tr("PDF, Word or a photo, up to 25 MB")}</span>
            <input
              type="file"
              accept={ACCEPTED_FILES}
              className="hidden"
              onChange={(e) => void choose(e.target.files?.[0])}
            />
          </label>
        )}
        {busy === "read" ? (
          <p className="flex items-center gap-2 text-[14px] text-muted">
            <Sparkles className="size-4 text-primary" />
            {tr("Reading the document…")}
          </p>
        ) : read ? (
          <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-primary-tint/50 px-3 py-2 text-[13.5px]">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            {read.kind
              ? tr("Read as: {kind}. Check the values below.", { kind: read.kind })
              : tr("Check the values below.")}
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-[var(--radius-control)] bg-bad-tint/40 px-3 py-2 text-[13.5px] text-bad"
          >
            {error}
          </p>
        ) : null}
        <Field
          label={t.is_certificate ? tr("Expiry date") : tr("Valid until")}
          htmlFor="doc-until"
          hint={
            t.validity_months && !t.is_certificate
              ? tr("Empty: valid for {n} months after approval.", { n: t.validity_months })
              : undefined
          }
        >
          <Input
            id="doc-until"
            type="date"
            value={v.valid_until}
            onChange={(e) => setV({ ...v, valid_until: e.target.value })}
          />
        </Field>
        {t.is_certificate ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={tr("Scheme")} htmlFor="doc-scheme" hint={tr("For example BRCGS Food Safety 9")}>
              <Input
                id="doc-scheme"
                value={v.scheme}
                onChange={(e) => setV({ ...v, scheme: e.target.value })}
              />
            </Field>
            <Field label={tr("Certification body")} htmlFor="doc-issuer">
              <Input
                id="doc-issuer"
                value={v.issuer}
                onChange={(e) => setV({ ...v, issuer: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <Field
          label={tr("Note")}
          htmlFor="doc-note"
          hint={tr("Optional. For example what changed since the last version.")}
        >
          <Textarea
            id="doc-note"
            rows={2}
            value={v.note}
            onChange={(e) => setV({ ...v, note: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}

/** Reads expiry date, scheme and issuer with the existing document analysis. Null when it cannot. */
async function readDocument(path: string, t: SupplierDocumentType): Promise<Read | null> {
  const res = await fetch("/api/extract", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      path,
      form: "suppliers.document",
      profile: {
        entity: `a supplier document of the kind "${t.name}" for a food business`,
        accepts: [t.name, "certificate", "declaration", "specification", "audit report", "agreement"],
        instructions:
          "valid_until is the expiry date (valid until, expires on, geldig tot) on the document, not the issue date. scheme is the standard and version on a certificate, for example 'BRCGS Food Safety 9' or 'IFS Food 8'. issuer is the certification body or the company that issued it.",
        autoSave: false,
      },
      fields: [
        { name: "valid_until", label: "Valid until", type: "date" },
        { name: "scheme", label: "Scheme", type: "text" },
        { name: "issuer", label: "Issued by", type: "text" },
      ],
      locale: "nl",
      today: today(),
    }),
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as {
    id?: string;
    documentType?: string;
    matches?: boolean;
    values?: Record<string, { value: unknown }>;
  } | null;
  if (!body) return null;
  const str = (k: string) =>
    typeof body.values?.[k]?.value === "string" ? (body.values[k].value as string) : undefined;
  return {
    extractionId: body.id,
    kind: body.documentType,
    valid_until: str("valid_until"),
    scheme: str("scheme"),
    issuer: str("issuer"),
  };
}

// ---------------------------------------------------------------------------
// Review a version
// ---------------------------------------------------------------------------

function ReviewSheet({
  open,
  onOpenChange,
  doc,
  type,
  supplier,
  all,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: SupplierDocument | null;
  type: SupplierDocumentType | null;
  supplier: Supplier;
  all: { types: SupplierDocumentType[]; documents: SupplierDocument[] };
}) {
  const { can, me } = useReadySession();
  const { update } = useTable("supplier_documents");
  const suppliersT = useTable("suppliers");
  const [v, setV] = React.useState({ valid_until: "", scheme: "", review_note: "" });
  const [busy, setBusy] = React.useState(false);
  // An error belongs to a field (expiry date, note) or to the whole review.
  const [error, setErrorState] = React.useState<{ field: "until" | "note" | null; text: string } | null>(
    null,
  );
  const setError = (text: string | null, field: "until" | "note" | null = null) =>
    setErrorState(text ? { field, text } : null);
  React.useEffect(() => {
    if (open && doc) {
      const proposed = doc.form_data
        ? specificationValidUntil(doc.form_data as FormData, type?.validity_months ?? null, today())
        : null;
      setV({ valid_until: doc.valid_until ?? proposed ?? "", scheme: doc.scheme ?? "", review_note: "" });
      setErrorState(null);
    }
  }, [open, doc, type]);
  if (!doc || !type) return null;
  const chain = doc.form_data ? chainCertificate(doc.form_data as FormData) : null;
  const reviewable = doc.status === "submitted" && can("suppliers.approve");

  const decide = async (status: "approved" | "rejected") => {
    if (status === "rejected" && !v.review_note.trim()) {
      document.getElementById("rv-note")?.focus();
      return setError(tr("Give the reason for rejecting, so the supplier knows what to fix."), "note");
    }
    if (status === "approved" && type.is_certificate && !v.valid_until) {
      document.getElementById("rv-until")?.focus();
      return setError(tr("Fill in the expiry date of the certificate."), "until");
    }
    setBusy(true);
    try {
      let validUntil = v.valid_until || null;
      if (status === "approved" && !validUntil && type.validity_months) {
        // The database sets this too; demo mode has no database.
        const d = new Date();
        d.setMonth(d.getMonth() + type.validity_months);
        validUntil = d.toISOString().slice(0, 10);
      }
      const saved = await update.mutateAsync({
        id: doc.id,
        patch: {
          status,
          valid_until: validUntil,
          scheme: v.scheme.trim() || null,
          review_note: v.review_note.trim() || null,
          reviewed_by: me?.full_name ?? null,
          reviewed_at: new Date().toISOString(),
        },
      });
      if (isDemoMode())
        await suppliersT.update.mutateAsync({
          id: supplier.id,
          patch: summaryFrom(
            supplier.id,
            all.types,
            all.documents.map((d) => (d.id === saved.id ? saved : d)),
          ),
        });
      toast.success(status === "approved" ? tr("Document approved") : tr("Document rejected"));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={`${tr(type.name)} v${doc.version}`}
      description={[supplier.name, doc.uploaded_by, formatDateTime(doc.created_at)]
        .filter(Boolean)
        .join(" · ")}
      footer={
        reviewable ? (
          <>
            <Button variant="danger" disabled={busy} onClick={() => void decide("rejected")}>
              {tr("Reject")}
            </Button>
            <Button disabled={busy} onClick={() => void decide("approved")}>
              {tr("Approve")}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {type.key === AUDIT_REPORT_TYPE && doc.file_path ? (
          <AuditReportCheck key={doc.id} documentId={doc.id} mayRun={can("suppliers.approve")} />
        ) : null}
        {doc.file_path ? (
          <FileView path={doc.file_path} name={doc.file_name} mime={doc.mime_type} size={doc.size} />
        ) : doc.form_data ? (
          <FormVersionCard doc={doc} all={all} supplierName={supplier.name} />
        ) : (
          <p className="text-[14px] text-muted">{doc.note ?? tr("Without file")}</p>
        )}
        {chain ? (
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3 text-[14px]">
            <p className="font-medium">{tr("Chain assurance: {name}", { name: chain.name })}</p>
            <p className="mt-0.5 text-muted">
              {chain.validUntil
                ? tr("Certificate valid until {date}", { date: formatDate(chain.validUntil) })
                : tr("No expiry date")}
            </p>
            {chain.scope ? <p className="mt-1.5 whitespace-pre-line">{chain.scope}</p> : null}
            {chain.file ? (
              <Button
                className="mt-2"
                variant="secondary"
                size="sm"
                onClick={() => void openStoredFile(chain.file!)}
              >
                <FileText />
                {tr("Open certificate")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {reviewable ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label={type.is_certificate ? tr("Expiry date") : tr("Valid until")}
                htmlFor="rv-until"
                required={type.is_certificate}
                error={error?.field === "until" ? error.text : undefined}
                hint={
                  chain?.validUntil && v.valid_until === chain.validUntil
                    ? tr("Taken from the chain certificate: a new version is asked when it expires.")
                    : type.validity_months && !type.is_certificate
                      ? tr("Empty: valid for {n} months after approval.", { n: type.validity_months })
                      : undefined
                }
              >
                <Input
                  id="rv-until"
                  type="date"
                  value={v.valid_until}
                  onChange={(e) => setV({ ...v, valid_until: e.target.value })}
                />
              </Field>
              {type.is_certificate ? (
                <Field label={tr("Scheme")} htmlFor="rv-scheme">
                  <Input
                    id="rv-scheme"
                    value={v.scheme}
                    onChange={(e) => setV({ ...v, scheme: e.target.value })}
                  />
                </Field>
              ) : null}
            </div>
            {error && !error.field ? (
              <p role="alert" className="text-[13.5px] text-bad">
                {error.text}
              </p>
            ) : null}
            <Field
              label={tr("Review note")}
              htmlFor="rv-note"
              hint={tr("Required when you reject. The supplier sees this note in the portal.")}
              error={error?.field === "note" ? error.text : undefined}
            >
              <Textarea
                id="rv-note"
                rows={3}
                value={v.review_note}
                onChange={(e) => setV({ ...v, review_note: e.target.value })}
              />
            </Field>
          </>
        ) : (
          <dl className="grid grid-cols-2 gap-3 text-[14px]">
            <div>
              <dt className="text-muted">{tr("Status")}</dt>
              <dd>
                {doc.status === "approved"
                  ? tr("Approved")
                  : doc.status === "rejected"
                    ? tr("Rejected")
                    : tr("To review")}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{tr("Valid until")}</dt>
              <dd>{formatDate(doc.valid_until)}</dd>
            </div>
            {doc.scheme ? (
              <div>
                <dt className="text-muted">{tr("Scheme")}</dt>
                <dd>{doc.scheme}</dd>
              </div>
            ) : null}
            {doc.reviewed_by ? (
              <div>
                <dt className="text-muted">{tr("Reviewed by")}</dt>
                <dd>
                  {doc.reviewed_by}, {formatDateTime(doc.reviewed_at)}
                </dd>
              </div>
            ) : null}
            {doc.review_note ? (
              <div className="col-span-2">
                <dt className="text-muted">{tr("Review note")}</dt>
                <dd className="whitespace-pre-line">{doc.review_note}</dd>
              </div>
            ) : null}
          </dl>
        )}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Article
// ---------------------------------------------------------------------------

const PRODUCT_TYPES = {
  trade: () => tr("Trade product"),
  private_label: () => tr("Private label"),
  processing: () => tr("For further processing"),
} as const;
const PACKAGING_LEVELS = {
  primary: () => tr("Primary (touches the product)"),
  secondary: () => tr("Secondary"),
  tertiary: () => tr("Tertiary (transport)"),
} as const;
const CATEGORIES = {
  chilled: () => tr("Chilled or frozen"),
  ambient: () => tr("Ambient (dry)"),
  packaging: () => tr("Packaging"),
  cleaning: () => tr("Cleaning agent"),
} as const;

function ArticleSheet({
  open,
  onOpenChange,
  supplier,
  article,
  all,
  types,
  typeOf,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  supplier: Supplier;
  article: SupplierArticle | null;
  all: SupplierArticle[];
  /** The supplier's types an article can belong to, with their names. Asked when there are several. */
  types: [string, string][];
  typeOf: (a: SupplierArticle) => string | null;
}) {
  const { insert, update } = useTable("supplier_articles");
  const { can } = useReadySession();
  const groups = (useRows("product_groups", { order: { column: "name" } }).data ?? []).filter(
    (g) => !g.archived_at,
  );
  type Draft = {
    article_number: string;
    name: string;
    supplier_type: string;
    product_group_id: string;
    product_type: string;
    category: string;
    packaging_level: string;
    ean: string;
    shelf_life_days: string;
    ph: string;
    aw: string;
    ready_to_eat: string;
    discontinued: boolean;
  };
  const from = (a: SupplierArticle | null): Draft => ({
    article_number: a?.article_number ?? "",
    name: a?.name ?? "",
    supplier_type: (a ? typeOf(a) : null) ?? "",
    product_group_id: a?.product_group_id ?? "",
    product_type: a?.product_type ?? "",
    category: a?.category ?? "",
    packaging_level: a?.packaging_level ?? "",
    ean: a?.ean ?? "",
    shelf_life_days: a?.shelf_life_days?.toString() ?? "",
    ph: a?.ph?.toString() ?? "",
    aw: a?.aw?.toString() ?? "",
    ready_to_eat: a?.ready_to_eat == null ? "" : a.ready_to_eat ? "yes" : "no",
    discontinued: a?.discontinued ?? false,
  });
  const [d, setD] = React.useState<Draft>(from(null));
  const [errors, setErrors] = React.useState<Partial<Record<keyof Draft | "form", string>>>({});
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setD(from(article));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, article]);
  const category = (d.category || null) as SupplierArticle["category"];
  const isFood = category !== "packaging" && category !== "cleaning";
  const assess = listeriaApplies({ category, ready_to_eat: d.ready_to_eat === "no" ? false : null });
  /** Shelf life, pH and aw only serve the Listeria assessment: asked for ready-to-eat products. */
  const asksProductData = isFood && d.ready_to_eat === "yes";
  const numOrNull = (s: string) => (s.trim() === "" ? null : parseDecimal(s));
  /** Field by field, so each message sits under the field it is about. */
  const check = (): Partial<Record<keyof Draft, string>> => {
    const e: Partial<Record<keyof Draft, string>> = {};
    const nr = d.article_number.trim();
    if (!nr) e.article_number = tr("Fill in the article number");
    else if (all.some((a) => a.id !== article?.id && a.article_number.toLowerCase() === nr.toLowerCase()))
      e.article_number = tr("This supplier already has an article with this number");
    if (!d.name.trim()) e.name = tr("Fill in the name of the article");
    if (types.length > 1 && !d.supplier_type)
      e.supplier_type = tr("Choose which supplier type this article belongs to");
    const days = asksProductData ? numOrNull(d.shelf_life_days) : null;
    if (days !== null && (!Number.isInteger(days) || days < 0))
      e.shelf_life_days = tr("Enter a whole number of days");
    const ph = asksProductData ? numOrNull(d.ph) : null;
    if (ph !== null && (Number.isNaN(ph) || ph < 0 || ph > 14)) e.ph = tr("Enter a pH between 0 and 14");
    const aw = asksProductData ? numOrNull(d.aw) : null;
    if (aw !== null && (Number.isNaN(aw) || aw < 0 || aw > 1)) e.aw = tr("Enter a value between 0 and 1");
    const ean = d.ean.replace(/\s/g, "");
    if (ean && !/^(\d{8}|\d{12,14})$/.test(ean)) e.ean = tr("An EAN has 8, 12, 13 or 14 digits");
    return e;
  };
  const save = async () => {
    const e = check();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      document.getElementById(`art-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const patch: Partial<SupplierArticle> = {
        article_number: d.article_number.trim(),
        name: d.name.trim(),
        ...(types.length > 1 ? { supplier_type: d.supplier_type } : {}),
        product_group_id: d.product_group_id || null,
        product_type: (d.product_type || null) as SupplierArticle["product_type"],
        category: (d.category || null) as SupplierArticle["category"],
        packaging_level: (d.packaging_level || null) as SupplierArticle["packaging_level"],
        ean: d.ean.replace(/\s/g, "") || null,
        // Hidden values are left as they are in an existing article, and not recorded for a new one.
        ...(asksProductData
          ? { shelf_life_days: numOrNull(d.shelf_life_days), ph: numOrNull(d.ph), aw: numOrNull(d.aw) }
          : article
            ? {}
            : { shelf_life_days: null, ph: null, aw: null }),
        ready_to_eat: d.ready_to_eat === "" ? null : d.ready_to_eat === "yes",
        discontinued: d.discontinued,
      };
      if (article) await update.mutateAsync({ id: article.id, patch });
      else await insert.mutateAsync({ ...patch, supplier_id: supplier.id });
      toast.success(article ? tr("Changes saved") : tr("Article added"));
      onOpenChange(false);
    } catch (err) {
      setErrors({
        form: tr("Could not save. {reason}", { reason: err instanceof Error ? err.message : String(err) }),
      });
    } finally {
      setBusy(false);
    }
  };
  const edit = (k: keyof Draft, value: string | boolean) => {
    setD({ ...d, [k]: value });
    if (errors[k]) setErrors({ ...errors, [k]: undefined });
  };
  const sel = (
    k: keyof Draft,
    label: string,
    options: [string, string][],
    { hint, required }: { hint?: string; required?: boolean } = {},
  ) => (
    <Field label={label} htmlFor={`art-${k}`} hint={hint} required={required} error={errors[k]}>
      <NativeSelect
        id={`art-${k}`}
        value={String(d[k])}
        aria-invalid={errors[k] ? true : undefined}
        onChange={(e) => edit(k, e.target.value)}
      >
        <option value="">{tr("Not set")}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
  const txt = (
    k: keyof Draft,
    label: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> & { hint?: string; required?: boolean } = {},
  ) => {
    const { hint, required, ...input } = extra;
    return (
      <Field label={label} htmlFor={`art-${k}`} hint={hint} required={required} error={errors[k]}>
        <Input
          id={`art-${k}`}
          value={String(d[k])}
          aria-invalid={errors[k] ? true : undefined}
          onChange={(e) => edit(k, e.target.value)}
          {...input}
        />
      </Field>
    );
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={article ? tr("Edit article") : tr("Add article")}
      description={supplier.name}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? tr("Saving…") : article ? tr("Save changes") : tr("Add article")}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[160px_1fr]">
          {txt("article_number", tr("Article number"), { required: true, autoComplete: "off" })}
          {txt("name", tr("Name"), { required: true })}
        </div>
        {types.length > 1
          ? sel("supplier_type", tr("Supplier type"), types, {
              required: true,
              hint: tr("Decides which documents are asked for this article."),
            })
          : null}
        {sel(
          "product_group_id",
          tr("Product group"),
          groups.map((g) => [g.id, `${g.code} ${g.name}`]),
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {sel(
            "product_type",
            tr("Product type"),
            Object.entries(PRODUCT_TYPES).map(([k, f]) => [k, f()]),
          )}
          {sel(
            "category",
            tr("Category"),
            Object.entries(CATEGORIES).map(([k, f]) => [k, f()]),
          )}
        </div>
        {isFood
          ? sel(
              "ready_to_eat",
              tr("Ready-to-eat"),
              [
                ["yes", tr("Yes")],
                // The database refuses "no" without this permission.
                ...(can("suppliers.approve") || d.ready_to_eat === "no"
                  ? [["no", tr("No")] as [string, string]]
                  : []),
              ],
              {
                hint: can("suppliers.approve")
                  ? tr("The Listeria assessment is only for ready-to-eat products. When in doubt: yes.")
                  : tr("Only someone who may approve suppliers can choose no."),
              },
            )
          : null}
        {asksProductData ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {txt("shelf_life_days", tr("Shelf life"), { inputMode: "numeric", hint: tr("In days") })}
              {txt("ph", "pH", { inputMode: "decimal", hint: tr("For example 4,2") })}
              {txt("aw", tr("Water activity (aw)"), { inputMode: "decimal", hint: tr("Between 0 and 1") })}
            </div>
            <p className="-mt-2 text-[13px] text-muted">
              {article
                ? tr("Shelf life, pH and water activity decide the Listeria assessment below.")
                : tr(
                    "Shelf life, pH and water activity decide the Listeria assessment, which opens after saving.",
                  )}
            </p>
          </>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {txt("ean", "EAN", { inputMode: "numeric", autoComplete: "off" })}
          {sel(
            "packaging_level",
            tr("Packaging level"),
            Object.entries(PACKAGING_LEVELS).map(([k, f]) => [k, f()]),
          )}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line px-4 py-3">
          <span className="text-[14px]">
            <span className="font-medium">{tr("No longer delivered")}</span>
            <span className="block text-[13px] text-muted">
              {tr("We stop asking documents for this article. Its history stays.")}
            </span>
          </span>
          <Switch checked={d.discontinued} onCheckedChange={(c) => edit("discontinued", c)} />
        </label>
        {errors.form ? (
          <p role="alert" className="text-[14px] text-bad">
            {errors.form}
          </p>
        ) : null}
        <button type="submit" className="hidden" />
        {article && assess ? (
          <section className="mt-2 border-t border-line pt-4">
            <h3 className="mb-1 text-[15px] font-semibold">{tr("Listeria assurance")}</h3>
            <p className="mb-3 text-[13px] text-muted">
              {tr(
                "Decision tree of the NVWA handbook food microbiology. Saved per answer; product data from above count once saved.",
              )}
            </p>
            <ListeriaPanel
              article={article}
              canAnswer={can("records.edit")}
              canDecide={can("suppliers.approve")}
            />
          </section>
        ) : null}
      </form>
    </Sheet>
  );
}

/** Names of these supplier types, in the order of the settings. */
export function supplierTypeNames(keys: string[], types: SupplierType[]): string[] {
  const known = types.filter((t) => keys.includes(t.key)).sort((a, b) => a.sort - b.sort);
  return [...known.map((t) => tr(t.name)), ...keys.filter((k) => !types.some((t) => t.key === k))];
}

/** Options of the supplier types, for forms; a type switched off stays visible for who already has it. */
export function supplierTypeOptions(types: SupplierType[], current: string[] = []) {
  return types
    .filter((t) => t.active || current.includes(t.key))
    .sort((a, b) => a.sort - b.sort)
    .map((t) => ({ value: t.key, label: tr(t.name) }));
}

/** A version filled in online: who signed, what changed, and the answers. */
function FormVersionCard({
  doc,
  all,
  supplierName,
}: {
  doc: SupplierDocument;
  all: { documents: SupplierDocument[] };
  supplierName: string;
}) {
  const { organization } = useReadySession();
  const [open, setOpen] = React.useState(false);
  const groups = useRows("product_groups").data ?? [];
  const hazards = useRows("hazards").data ?? [];
  const previous =
    all.documents
      .filter(
        (d) =>
          d.supplier_id === doc.supplier_id &&
          d.type_key === doc.type_key &&
          (d.article_id ?? null) === (doc.article_id ?? null) &&
          d.version < doc.version &&
          d.form_data,
      )
      .sort((a, b) => b.version - a.version)[0] ?? null;
  const formSettings = (useRows("form_settings").data ?? []) as FormSettings[];
  const form = formOf(doc);
  const changed =
    form && previous?.form_data
      ? changedFields(form, doc.form_data as FormData, previous.form_data as FormData)
      : null;
  const ctx: FormContext = {
    org: organization.name,
    locale: getLocale(),
    productGroups: groups.map((g) => ({ id: g.id, code: g.code, name: g.name })),
    hazards: hazards.flatMap((h) => {
      const g = groups.find((x) => x.id === h.product_group_id);
      return g ? [{ id: h.id, group: g.id, groupName: g.name, name: h.name }] : [];
    }),
    openFile: (p) => void openStoredFile(p),
    hidden: Object.fromEntries(formSettings.map((f) => [f.form_key, f.hidden])),
  };
  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3">
      <p className="text-[15px] font-medium">{tr("Filled in online")}</p>
      <p className="mt-0.5 text-[13.5px] text-muted">
        {changed
          ? changed.length
            ? tr("{n} answers changed since v{v}", { n: changed.length, v: previous!.version })
            : tr("Nothing changed since v{n}.", { n: previous!.version })
          : tr("First version filled in online")}
      </p>
      <Button className="mt-2" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <FileText />
        {tr("View answers")}
      </Button>
      <FormAnswersSheet
        open={open}
        onOpenChange={setOpen}
        doc={doc}
        previous={previous}
        ctx={ctx}
        subtitle={supplierName}
      />
    </div>
  );
}

async function openStoredFile(path: string) {
  if (isDemoMode()) {
    const { getDemoRepo } = await import("@/data/demo-repo");
    window.open(await getDemoRepo().fileUrl(path), "_blank", "noopener");
  } else window.open(`/api/files?path=${encodeURIComponent(path)}`, "_blank", "noopener");
}
