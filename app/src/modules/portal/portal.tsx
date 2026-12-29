// The supplier portal: what a contact of a supplier sees after signing in. One screen with its own
// dossier: which documents are asked, their state, and uploading a new version for review.
// The rules are the same as on the supplier page (src/domain/supplier-dossier.ts).
import * as React from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderUp,
  LogOut,
  PencilLine,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useReadySession, useSession } from "@/app/session";
import { Wordmark } from "@/components/app/wordmark";
import { LanguageSwitch } from "@/components/app/language-switch";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill, type Tone } from "@/components/ui/status";
import {
  askedOfArticle,
  buildDossier,
  typesFor,
  type DocSlot,
  type DocState,
} from "@/domain/supplier-dossier";
import { DossierImportSheet } from "@/modules/suppliers/dossier-import-sheet";
import type { Supplier, SupplierArticle, SupplierDocument, SupplierDocumentType } from "@/domain/types";
import { MAX_FILE_BYTES } from "@/data/repo";
import { ACCEPTED_FILES, formatBytes } from "@/modules/documents/file-view";
import { formatDate, formatDateTime, today } from "@/lib/format";
import { storedLocale, tr, trn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { PortalApi, PortalChoice, PortalData, PortalSubmission, QuickStartResult } from "./api";
import { QuickStart } from "./portal-quickstart";
import { PortalForm, type FormTarget, type PortalFormApi } from "./portal-form";
import { COMPANY_FORM, STANDARD_FORMS } from "@/domain/forms/standard";
import { missingFields, withHidden } from "@/domain/forms/engine";
import { asksListeria, PortalListeria } from "./portal-listeria";
import type { ListeriaQuestion } from "@/domain/types";
import type { FormContext } from "@/modules/forms/form-fields";
import { FormAnswersSheet } from "@/modules/forms/form-answers-sheet";

const STATE: Record<DocState, { label: () => string; tone: Tone }> = {
  missing: { label: () => tr("Missing"), tone: "bad" },
  rejected: { label: () => tr("Rejected"), tone: "bad" },
  in_review: { label: () => tr("Being reviewed"), tone: "primary" },
  expired: { label: () => tr("Expired"), tone: "bad" },
  expiring: { label: () => tr("Expires soon"), tone: "warn" },
  valid: { label: () => tr("Valid"), tone: "good" },
};

type Target = { type: SupplierDocumentType; article: SupplierArticle | null };

/** The portal calls for one chosen customer. */
interface CustomerPortal extends PortalFormApi {
  load(): Promise<PortalData | null>;
  submit(s: PortalSubmission): Promise<{ error: string | null; version: number | null }>;
  answerListeria(articleId: string, key: ListeriaQuestion, value: boolean | null): Promise<void>;
  quickStart(paths: string[], website: string): Promise<QuickStartResult>;
}

const forCustomer = (api: PortalApi, contactId: string): CustomerPortal => ({
  load: () => api.load(contactId),
  upload: (supplierId, file) => api.upload(contactId, supplierId, file),
  submit: (s) => api.submit(contactId, s),
  fileUrl: (path) => api.fileUrl(contactId, path),
  saveDraft: (slot, data, step) => api.saveDraft(contactId, slot, data, step),
  submitForm: (slot, data) => api.submitForm(contactId, slot, data),
  saveProfile: (data) => api.saveProfile(contactId, data),
  prefill: (typeKey, path) => api.prefill(contactId, typeKey, path),
  readCertificate: (path) => api.readCertificate(contactId, path),
  answerListeria: (articleId, key, value) => api.answerListeria(contactId, articleId, key, value),
  quickStart: (paths, website) => api.quickStart(contactId, paths, website),
});

/** Opening a form, and the drafts, for every row of the dossier. */
const FillContext = React.createContext<{
  onFill: (t: FormTarget) => void;
  drafts: PortalData["drafts"];
  formSettings: PortalData["formSettings"];
  formCtx: FormContext;
}>({ onFill: () => {}, drafts: [], formSettings: {}, formCtx: { org: "", productGroups: [], hazards: [] } });

// The chosen customer survives a reload of this tab, not a new sign-in.
const CHOICE_KEY = "qlopt.portal.contact";
const readChoice = () => {
  try {
    return sessionStorage.getItem(CHOICE_KEY);
  } catch {
    return null;
  }
};
const writeChoice = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(CHOICE_KEY, id);
    else sessionStorage.removeItem(CHOICE_KEY);
  } catch {
    // Private mode: the choice lasts until the page reloads.
  }
};

export function SupplierPortal() {
  const session = useSession();
  const api = session.portal!;
  const choicesQ = useQuery({ queryKey: ["portal", "choices"], queryFn: () => api.choices() });
  const choices = choicesQ.data ?? [];
  const [picked, setPicked] = React.useState<string | null>(() => readChoice());
  // One customer: no choice to make. A stored choice that no longer exists is dropped.
  const contactId =
    choices.length === 1
      ? choices[0].contact_id
      : picked && choices.some((c) => c.contact_id === picked)
        ? picked
        : null;
  const choose = (id: string | null) => {
    writeChoice(id);
    setPicked(id);
  };

  const portal = React.useMemo(() => (contactId ? forCustomer(api, contactId) : null), [api, contactId]);
  const { data, isLoading, error } = useQuery({
    queryKey: ["portal", "data", contactId],
    queryFn: () => portal!.load(),
    enabled: Boolean(portal),
  });
  const [target, setTarget] = React.useState<Target | null>(null);
  const [formTarget, setFormTarget] = React.useState<FormTarget | null>(null);
  React.useEffect(() => setFormTarget(null), [contactId]);

  // Before the contact chose a language on this device: the language the organisation set for it.
  const applied = React.useRef(false);
  React.useEffect(() => {
    if (!data || applied.current) return;
    applied.current = true;
    if (!storedLocale() && data.contact.locale !== session.locale)
      void session.changeLocale(data.contact.locale);
  }, [data, session]);

  const signOut = () => {
    writeChoice(null);
    void session.signOut();
  };

  let body: React.ReactNode;
  if (choicesQ.isLoading || (portal && isLoading))
    body = <p className="text-[15px] text-muted">{tr("Loading…")}</p>;
  else if (choicesQ.error || error)
    body = <p className="text-[15px] text-bad">{tr("Something went wrong. Try again.")}</p>;
  else if (!choices.length) body = <NoPortalAccess onSignOut={signOut} />;
  else if (!portal) body = <CustomerChoice api={api} choices={choices} onChoose={choose} />;
  else if (!data) body = <NoPortalAccess onSignOut={signOut} />;
  else if (formTarget)
    body = (
      <PortalForm
        target={formTarget}
        data={data}
        api={portal}
        onClose={() => setFormTarget(null)}
        onUpload={setTarget}
      />
    );
  else
    body = (
      <FillContext.Provider
        value={{
          onFill: setFormTarget,
          drafts: data.drafts,
          formSettings: data.formSettings,
          formCtx: {
            hidden: data.formSettings,
            org: data.organization.name,
            locale: session.locale,
            productGroups: data.productGroups,
            hazards: data.hazards,
            openFile: (p) => void portal.fileUrl(p).then((u) => window.open(u, "_blank", "noopener")),
          },
        }}
      >
        <PortalDossier data={data} onUpload={setTarget} api={portal} />
      </FillContext.Provider>
    );

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[880px] items-center justify-between gap-4 px-5 py-3 md:px-8">
          <div className="flex items-center gap-3">
            <Wordmark className="h-6" />
            <span className="hidden text-[13.5px] text-muted sm:inline">{tr("Supplier portal")}</span>
          </div>
          <div className="flex items-center gap-2">
            {portal && choices.length > 1 ? (
              <Button variant="quiet" size="sm" onClick={() => choose(null)}>
                <ArrowLeftRight />
                {tr("Other customer")}
              </Button>
            ) : null}
            <LanguageSwitch />
            <Button variant="quiet" size="sm" onClick={signOut}>
              <LogOut />
              {tr("Sign out")}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[880px] px-5 pb-16 pt-8 md:px-8">{body}</main>
      {data && portal ? (
        <PortalUploadSheet
          open={target !== null}
          onOpenChange={(o) => !o && setTarget(null)}
          target={target}
          data={data}
          api={portal}
        />
      ) : null}
    </div>
  );
}

/** For a login that supplies several Qlopt customers: first choose for whom to work. */
function CustomerChoice({
  api,
  choices,
  onChoose,
}: {
  api: PortalApi;
  choices: PortalChoice[];
  onChoose: (contactId: string) => void;
}) {
  // What is still to do per customer, so the supplier sees where work waits.
  const loads = useQueries({
    queries: choices.map((c) => ({
      queryKey: ["portal", "data", c.contact_id],
      queryFn: () => api.load(c.contact_id),
    })),
  });
  // The language the customer set for this contact, until the contact picks one on this device.
  const session = useSession();
  const first = loads[0]?.data;
  React.useEffect(() => {
    if (first && !storedLocale() && first.contact.locale !== session.locale)
      void session.changeLocale(first.contact.locale);
  }, [first, session]);
  return (
    <>
      <h1 className="font-display text-[30px] leading-tight md:text-[36px]">{tr("Choose a customer")}</h1>
      <p className="mt-2 text-[15px] text-muted">
        {tr(
          "Your account is linked to several customers that use Qlopt. Choose for whom you want to upload documents.",
        )}
      </p>
      <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
        {choices.map((c, i) => {
          const d = loads[i]?.data;
          const tasks = d
            ? buildDossier(d.supplier as Supplier, d.types, d.articles, d.documents, today(), d.studyFor)
                .tasks.length
            : null;
          return (
            <li key={c.contact_id}>
              <button
                type="button"
                onClick={() => onChoose(c.contact_id)}
                className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-primary-tint/50 focus-visible:bg-primary-tint/50 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{c.organization_name}</span>
                  <span className="block text-[13.5px] text-muted">
                    {tr("As supplier: {name}", { name: c.supplier_name })}
                  </span>
                </span>
                {tasks === null ? null : tasks ? (
                  <StatusPill tone="warn">{trn(tasks, "{n} to upload", "{n} to upload")}</StatusPill>
                ) : (
                  <StatusPill tone="good">{tr("Complete")}</StatusPill>
                )}
                <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function NoPortalAccess({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="max-w-md">
      <h1 className="font-display text-[28px]">{tr("No access")}</h1>
      <p className="mt-2 text-[15px] text-muted">
        {tr(
          "This login no longer has access to the supplier portal. Contact your customer for a new invitation.",
        )}
      </p>
      <Button className="mt-6" variant="secondary" onClick={onSignOut}>
        {tr("Sign out")}
      </Button>
    </div>
  );
}

function PortalDossier({
  data,
  onUpload,
  api,
}: {
  data: PortalData;
  onUpload: (t: Target) => void;
  api: CustomerPortal;
}) {
  const dossier = buildDossier(
    data.supplier as Supplier,
    data.types,
    data.articles,
    data.documents,
    today(),
    data.studyFor,
  );
  const tasks = dossier.tasks.length;
  const inReview = dossier.toReview.length;
  const articles = dossier.articleSlots.filter(
    (a) => !a.article.discontinued && (a.slots.length || asksListeria(a.article)),
  );
  const [bulk, setBulk] = React.useState(false);
  const queryClient = useQueryClient();
  const session = useSession();

  return (
    <>
      <p className="text-[13.5px] text-muted">
        {tr("Supplier portal of {name}", { name: data.organization.name })}
      </p>
      <h1 className="font-display mt-1 text-[30px] leading-tight md:text-[36px]">{data.supplier.name}</h1>
      {data.supplierTypeNames.length ? (
        <p className="mt-1 text-[15px] text-muted">{data.supplierTypeNames.map((n) => tr(n)).join(" · ")}</p>
      ) : null}

      <div
        className={cn(
          "mt-6 rounded-[var(--radius-panel)] border px-5 py-4",
          tasks ? "border-warn/40 bg-warn-tint/40" : "border-line bg-surface",
        )}
      >
        <p className="text-[16px] font-semibold">
          {tasks
            ? trn(tasks, "{n} document to upload", "{n} documents to upload")
            : tr("Your documents are complete")}
        </p>
        <p className="mt-1 text-[14px] text-muted">
          {tasks
            ? tr(
                "Documents that are missing, expired, expire within three months or were rejected. {name} reviews every upload.",
                { name: data.organization.name },
              )
            : tr("{name} lets you know when a document needs a new version.", {
                name: data.organization.name,
              })}
          {inReview
            ? " " + trn(inReview, "{n} upload is being reviewed.", "{n} uploads are being reviewed.")
            : ""}
        </p>
        {data.supplier.supplier_types?.length ? (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setBulk(true)}>
            <FolderUp />
            {tr("Upload several documents at once")}
          </Button>
        ) : null}
      </div>
      <DossierImportSheet
        open={bulk}
        onClose={() => setBulk(false)}
        title={tr("Upload several documents at once")}
        types={typesFor(data.types, data.supplier.supplier_types).filter(
          (t) => t.scope === "article" || dossier.supplierSlots.some((s) => s.type.key === t.key),
        )}
        articles={data.articles.filter((a) => !a.discontinued)}
        otherNumbers={new Set()}
        askedFor={(key, id) => askedOfArticle(dossier, key, id)}
        writer={{
          upload: (f) => api.upload(data.supplier.id, f),
          submit: async (v) => {
            const r = await api.submit({ ...v, valid_until: null, scheme: null, issuer: null, note: null });
            if (r.error) throw new Error(r.error);
          },
        }}
        onDone={() => void queryClient.invalidateQueries({ queryKey: ["portal"] })}
      />

      {!data.supplier.supplier_types?.length ? (
        <p className="mt-8 text-[15px] text-muted">
          {tr("{name} has not yet set which documents it needs from you.", { name: data.organization.name })}
        </p>
      ) : (
        <>
          <QuickStart data={data} api={api} locale={session.locale} />
          <CompanyDetails data={data} />
          <PortalSection title={tr("Company documents")}>
            <PortalSlots slots={dossier.supplierSlots} onUpload={onUpload} api={api} />
          </PortalSection>
          {articles.map(({ article, slots }) => (
            <PortalSection
              key={article.id}
              title={`${article.article_number} ${article.name}`}
              aside={tr("Per product")}
            >
              {slots.length ? <PortalSlots slots={slots} onUpload={onUpload} api={api} /> : null}
              {asksListeria(article) ? (
                <PortalListeria article={article} data={data} answer={api.answerListeria} />
              ) : null}
            </PortalSection>
          ))}
        </>
      )}
    </>
  );
}

function PortalSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-9">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {aside ? <span className="text-[13px] text-muted">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function PortalSlots({
  slots,
  onUpload,
  api,
}: {
  slots: DocSlot[];
  onUpload: (t: Target) => void;
  api: CustomerPortal;
}) {
  const [more, setMore] = React.useState(false);
  const quiet = (s: DocSlot) => Boolean(s.coveredBy) || (!s.required && s.versions.length === 0);
  const main = slots.filter((s) => !quiet(s));
  const rest = slots.filter(quiet);
  const shown = more ? slots : main;
  return (
    <>
      {shown.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          {shown.map((s) => (
            <PortalSlotRow
              key={`${s.type.key}:${s.article?.id ?? ""}`}
              slot={s}
              api={api}
              onUpload={() => onUpload({ type: s.type, article: s.article })}
            />
          ))}
        </ul>
      ) : null}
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
    </>
  );
}

function PortalSlotRow({
  slot: s,
  onUpload,
  api,
}: {
  slot: DocSlot;
  onUpload: () => void;
  api: CustomerPortal;
}) {
  const [open, setOpen] = React.useState(false);
  const fill = React.useContext(FillContext);
  const standard = s.type.form ? STANDARD_FORMS[s.type.form] : undefined;
  const form = standard ? withHidden(standard, fill.formSettings[standard.key]) : undefined;
  const draft = fill.drafts.find(
    (d) => d.type_key === s.type.key && (d.article_id ?? null) === (s.article?.id ?? null),
  );
  const optional = !s.required && s.versions.length === 0;
  const st = s.coveredBy ? { label: () => tr("Covered"), tone: "neutral" as Tone } : STATE[s.state];
  const latest = s.latest;
  const approved = s.versions.find((v) => v.status === "approved");
  return (
    <li className="px-4 py-3.5 md:px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{tr(s.type.name)}</p>
          {s.type.description && (s.todo || optional) ? (
            <p className="mt-0.5 text-[13.5px] text-muted">{tr(s.type.description)}</p>
          ) : null}
          <p className="mt-0.5 text-[13.5px] text-muted">
            {s.coveredBy
              ? tr("Covered by: {name}", { name: tr(s.coveredBy) })
              : optional
                ? tr("Optional")
                : latest
                  ? [
                      `v${latest.version}`,
                      approved?.valid_until
                        ? tr("valid until {date}", { date: formatDate(approved.valid_until) })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : s.type.alt_group
                    ? tr("One of: {group}", { group: tr(s.type.alt_group) })
                    : tr("Not uploaded yet")}
          </p>
          {draft ? (
            <p className="mt-1 text-[13px] text-primary">
              {tr("Draft saved {time}", { time: formatDateTime(draft.updated_at) })}
            </p>
          ) : null}
          {latest?.status === "rejected" && latest.review_note ? (
            <p className="mt-2 rounded-[var(--radius-control)] bg-bad-tint/50 px-3 py-2 text-[13.5px]">
              <span className="font-medium">{tr("Reason for rejection")}:</span> {latest.review_note}
            </p>
          ) : null}
        </div>
        {!optional ? <StatusPill tone={st.tone}>{st.label()}</StatusPill> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {s.state !== "in_review" && form ? (
          <Button
            variant={s.todo && !s.coveredBy ? "secondary" : "quiet"}
            size="sm"
            onClick={() => fill.onFill({ kind: "document", type: s.type, article: s.article, form })}
          >
            <PencilLine />
            {draft ? tr("Continue filling in") : latest ? tr("New version online") : tr("Fill in online")}
          </Button>
        ) : null}
        {s.state !== "in_review" ? (
          <Button
            variant={s.todo && !s.coveredBy && !form ? "secondary" : "quiet"}
            size="sm"
            onClick={onUpload}
          >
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
            <PortalVersion key={v.id} v={v} api={api} />
          ))}
        </ol>
      ) : null}
    </li>
  );
}

function PortalVersion({ v, api }: { v: SupplierDocument; api: CustomerPortal }) {
  const [show, setShow] = React.useState(false);
  const fill = React.useContext(FillContext);
  const open = async () => {
    if (!v.file_path) return;
    try {
      window.open(await api.fileUrl(v.file_path), "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
    }
  };
  return (
    <li>
      <span className="font-medium">v{v.version}</span> · {STATE_OF[v.status]()} ·{" "}
      {formatDate(v.created_at.slice(0, 10))}
      {v.file_path ? (
        <button
          type="button"
          onClick={() => void open()}
          className="ml-2 inline-flex items-center gap-1 text-primary"
        >
          <FileText className="size-3.5" />
          {v.file_name ?? tr("File")}
        </button>
      ) : null}
      {v.form_data ? (
        <button
          type="button"
          onClick={() => setShow(true)}
          className="ml-2 inline-flex items-center gap-1 text-primary"
        >
          <FileText className="size-3.5" />
          {tr("Filled in online")}
        </button>
      ) : null}
      <FormAnswersSheet open={show} onOpenChange={setShow} doc={v} ctx={fill.formCtx} />
    </li>
  );
}

const STATE_OF: Record<SupplierDocument["status"], () => string> = {
  submitted: () => tr("Being reviewed"),
  approved: () => tr("Approved"),
  rejected: () => tr("Rejected"),
};

function PortalUploadSheet({
  open,
  onOpenChange,
  target,
  data,
  api,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  target: Target | null;
  data: PortalData;
  api: CustomerPortal;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = React.useState<{
    path: string;
    name: string;
    size: number;
    mime: string | null;
  } | null>(null);
  const [v, setV] = React.useState({ valid_until: "", scheme: "", issuer: "", note: "" });
  const [busy, setBusy] = React.useState<null | "upload" | "save">(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setFile(null);
      setV({ valid_until: "", scheme: "", issuer: "", note: "" });
      setError(null);
    }
  }, [open]);
  if (!target) return null;
  const t = target.type;

  const choose = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES)
      return setError(tr("This file is larger than 25 MB. Choose a smaller file or a compressed PDF."));
    setError(null);
    setBusy("upload");
    try {
      const path = await api.upload(data.supplier.id, f);
      setFile({ path, name: f.name, size: f.size, mime: f.type || null });
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!file) return setError(tr("Choose a file first."));
    if (t.is_certificate && !v.valid_until) {
      document.getElementById("portal-until")?.focus();
      return setError(tr("Fill in the expiry date of the certificate."));
    }
    setBusy("save");
    try {
      const r = await api.submit({
        type_key: t.key,
        article_id: target.article?.id ?? null,
        file_path: file.path,
        file_name: file.name,
        mime_type: file.mime,
        size: file.size,
        valid_until: v.valid_until || null,
        scheme: v.scheme.trim() || null,
        issuer: v.issuer.trim() || null,
        note: v.note.trim() || null,
      });
      if (r.error) {
        setError(tr(r.error));
        return;
      }
      toast.success(tr("Thank you. {name} will review the document.", { name: data.organization.name }));
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr(t.name)}
      description={
        target.article ? `${target.article.article_number} ${target.article.name}` : data.supplier.name
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy !== null || !file} onClick={() => void save()}>
            {busy === "save" ? tr("Saving…") : tr("Send for review")}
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
          htmlFor="portal-until"
          required={t.is_certificate}
          hint={t.is_certificate ? undefined : tr("Only if the document states it.")}
        >
          <Input
            id="portal-until"
            type="date"
            value={v.valid_until}
            onChange={(e) => setV({ ...v, valid_until: e.target.value })}
          />
        </Field>
        {t.is_certificate ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={tr("Scheme")} htmlFor="portal-scheme" hint={tr("For example BRCGS Food Safety 9")}>
              <Input
                id="portal-scheme"
                value={v.scheme}
                onChange={(e) => setV({ ...v, scheme: e.target.value })}
              />
            </Field>
            <Field label={tr("Certification body")} htmlFor="portal-issuer">
              <Input
                id="portal-issuer"
                value={v.issuer}
                onChange={(e) => setV({ ...v, issuer: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <Field
          label={tr("Note for {name}", { name: data.organization.name })}
          htmlFor="portal-note"
          hint={tr("Optional.")}
        >
          <Textarea
            id="portal-note"
            rows={3}
            value={v.note}
            onChange={(e) => setV({ ...v, note: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}

/** Company and contact details: once per supplier, for all documents. */
function CompanyDetails({ data }: { data: PortalData }) {
  const fill = React.useContext(FillContext);
  const profile = data.supplier.profile ?? {};
  const complete = missingFields(COMPANY_FORM, profile).length === 0;
  const filled = Object.keys(profile).length > 0;
  return (
    <section className="mt-9">
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3.5 md:px-5">
        <Building2 className="size-5 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{tr("Company and contact details")}</p>
          <p className="text-[13.5px] text-muted">
            {complete
              ? [profile.postcode_plaats, profile.qa_naam].filter(Boolean).join(" · ")
              : tr("Address and contact persons, once for all documents.")}
          </p>
        </div>
        <StatusPill tone={complete ? "good" : "warn"}>
          {complete ? tr("Complete") : tr("To fill in")}
        </StatusPill>
        <Button
          variant={complete ? "quiet" : "secondary"}
          size="sm"
          onClick={() => fill.onFill({ kind: "company", form: COMPANY_FORM })}
        >
          <PencilLine />
          {filled ? tr("Change") : tr("Fill in")}
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Preview for QA: the portal as this supplier's contacts see it (from Jan Posthumus' "als leverancier")
// ---------------------------------------------------------------------------

const PREVIEW_ONLY = "This is a preview. Nothing is saved.";

/** Read-only: QA looks, nothing is sent. Opening a file works. */
const previewPortal = (
  load: () => Promise<PortalData | null>,
  fileUrl: (p: string) => Promise<string>,
): CustomerPortal => {
  const no = () => Promise.reject(new Error(PREVIEW_ONLY));
  return {
    load,
    upload: no,
    submit: no,
    fileUrl,
    saveDraft: () => Promise.resolve(),
    submitForm: no,
    saveProfile: no,
    prefill: no,
    readCertificate: no,
    answerListeria: no,
    quickStart: no,
  };
};

export function SupplierPortalPreview({ supplierId }: { supplierId: string }) {
  const { repo, me, locale } = useReadySession();
  const portal = React.useMemo(
    () =>
      previewPortal(
        async () => {
          const { portalDataOf } = await import("./api");
          return portalDataOf(repo, supplierId, {
            id: "preview",
            full_name: me.full_name,
            email: "",
            locale: locale === "en" ? "en" : "nl",
          });
        },
        (p) => repo.fileUrl(p),
      ),
    [repo, supplierId, me.full_name, locale],
  );
  const { data, isLoading } = useQuery({
    queryKey: ["portal-preview", supplierId],
    queryFn: () => portal.load(),
  });
  const [formTarget, setFormTarget] = React.useState<FormTarget | null>(null);
  if (isLoading) return <p className="text-[15px] text-muted">{tr("Loading…")}</p>;
  if (!data) return <p className="text-[15px] text-muted">{tr("Not found")}</p>;
  return (
    <div className="mx-auto max-w-[880px]">
      <p className="mb-6 rounded-[var(--radius-control)] bg-primary/[0.06] px-3 py-2.5 text-[13.5px]">
        {tr("Preview: this is how contacts of this supplier see the portal. Nothing you do here is saved.")}
      </p>
      {formTarget ? (
        <PortalForm
          target={formTarget}
          data={data}
          api={portal}
          onClose={() => setFormTarget(null)}
          onUpload={() => toast.info(tr(PREVIEW_ONLY))}
        />
      ) : (
        <FillContext.Provider
          value={{
            onFill: setFormTarget,
            drafts: data.drafts,
            formSettings: data.formSettings,
            formCtx: {
              hidden: data.formSettings,
              org: data.organization.name,
              locale,
              productGroups: data.productGroups,
              hazards: data.hazards,
              openFile: (p) => void portal.fileUrl(p).then((u) => window.open(u, "_blank", "noopener")),
            },
          }}
        >
          <PortalDossier data={data} onUpload={() => toast.info(tr(PREVIEW_ONLY))} api={portal} />
        </FillContext.Provider>
      )}
    </div>
  );
}
