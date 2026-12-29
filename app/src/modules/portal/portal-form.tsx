// Filling in a form in the supplier portal: step by step, every step kept as a draft, checked on submit
// (and again on the server). A new version starts from the previous answers; an article form can copy the
// answers of another article. Company details are the same engine, saved on the supplier.
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Copy, Send, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import {
  carryOver,
  holds,
  missingFields,
  prefillTargets,
  type FormData,
  type FormDefinition,
  type Missing,
} from "@/domain/forms/engine";
import type { SupplierArticle, SupplierDocumentType } from "@/domain/types";
import { formatDateTime, today } from "@/lib/format";
import { tr, trn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { StepFields, textFor, type FormContext } from "@/modules/forms/form-fields";
import { useSession } from "@/app/session";
import { buildDossier } from "@/domain/supplier-dossier";
import type { Supplier } from "@/domain/types";
import { StatusPill } from "@/components/ui/status";
import type { CertificateResult, FormSlot, PortalData, PrefillResult, SubmitFormResult } from "./api";

export interface PortalFormApi {
  upload(supplierId: string, file: File): Promise<string>;
  fileUrl(path: string): Promise<string>;
  saveDraft(slot: FormSlot, data: FormData, step: number): Promise<void>;
  submitForm(slot: FormSlot, data: FormData): Promise<SubmitFormResult>;
  saveProfile(data: FormData): Promise<SubmitFormResult>;
  prefill(typeKey: string, path: string): Promise<PrefillResult>;
  readCertificate(path: string): Promise<CertificateResult>;
}

export type FormTarget =
  | { kind: "document"; type: SupplierDocumentType; article: SupplierArticle | null; form: FormDefinition }
  | { kind: "company"; form: FormDefinition };

const sameSlot = (a: { type_key: string; article_id: string | null }, b: FormSlot) =>
  a.type_key === b.type_key && (a.article_id ?? null) === b.article_id;

/** The draft slot of the company details (quick start fills it; saving the details removes it). */
export const COMPANY_SLOT: FormSlot = { type_key: "_company", article_id: null };

/**
 * Answers we already know, so the supplier does not type them again: today's date, the company name, and the
 * signer's name, email and phone from the contact and the company details. Only for empty fields of this form;
 * whatever the supplier typed wins. Never a declaration or the tick that signs.
 */
export function knownAnswers(form: FormDefinition, data: PortalData, answers: FormData): FormData {
  const keys = new Set(form.steps.flatMap((s) => s.fields.map((f) => f.key)));
  const profile = (data.supplier.profile ?? {}) as FormData;
  const known: FormData = {
    datum: today(),
    bedrijfsnaam: data.supplier.name,
    leverancier: data.supplier.name,
    naam: data.contact?.full_name ?? "",
    onderteken_naam: data.contact?.full_name ?? "",
    email: data.contact?.email ?? "",
    telefoon: typeof profile.telefoon === "string" ? profile.telefoon : "",
  };
  const out = { ...answers };
  for (const [k, v] of Object.entries(known)) {
    const cur = out[k];
    if (keys.has(k) && v && (cur === undefined || cur === "")) out[k] = v;
  }
  return out;
}

/** Where a form starts: the draft, else the previous version, else the company's known details. */
export function startingPoint(
  target: FormTarget,
  data: PortalData,
): { answers: FormData; step: number; from: string | null } {
  if (target.kind === "company") {
    const draft = data.drafts.find((d) => sameSlot(d, COMPANY_SLOT));
    return { answers: { ...(data.supplier.profile ?? {}), ...(draft?.data ?? {}) }, step: 0, from: null };
  }
  const slot = { type_key: target.type.key, article_id: target.article?.id ?? null };
  const draft = data.drafts.find((d) => sameSlot(d, slot));
  if (draft)
    return { answers: knownAnswers(target.form, data, { ...draft.data }), step: draft.step, from: null };
  const previous = data.documents
    .filter((d) => sameSlot(d, slot) && d.form_data)
    .sort((a, b) => b.version - a.version)[0];
  if (previous)
    return {
      answers: knownAnswers(target.form, data, carryOver(previous.form_data as FormData)),
      step: 0,
      from: `v${previous.version}`,
    };
  const answers: FormData = {};
  if (target.form.key === "supplier_specification" && data.linkedGroups.length)
    answers.productgroepen = data.linkedGroups;
  return { answers: knownAnswers(target.form, data, answers), step: 0, from: null };
}

export function PortalForm({
  target,
  data,
  api,
  onClose,
  onUpload,
}: {
  target: FormTarget;
  data: PortalData;
  api: PortalFormApi;
  onClose: () => void;
  /** Opens the upload of a document version (for the upload places within a step). */
  onUpload: (t: { type: SupplierDocumentType; article: SupplierArticle | null }) => void;
}) {
  const session = useSession();
  const queryClient = useQueryClient();
  const start = React.useMemo(() => startingPoint(target, data), [target, data]);
  const [answers, setAnswers] = React.useState<FormData>(start.answers);
  const [step, setStep] = React.useState(Math.min(start.step, target.form.steps.length - 1));
  const [missing, setMissing] = React.useState<Missing[]>([]);
  const [savedAt, setSavedAt] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const dirty = React.useRef(false);
  const form = target.form;
  const slot: FormSlot | null =
    target.kind === "document" ? { type_key: target.type.key, article_id: target.article?.id ?? null } : null;
  const last = step === form.steps.length - 1;
  const org = data.organization.name;

  const ctx: FormContext = {
    org,
    locale: session.locale,
    productGroups: data.productGroups,
    hazards: data.hazards,
    upload: (f) => api.upload(data.supplier.id, f),
    readCertificate: (p) => api.readCertificate(p),
    openFile: (p) => void api.fileUrl(p).then((u) => window.open(u, "_blank", "noopener")),
  };

  const set = (key: string, value: string | string[] | null) => {
    dirty.current = true;
    setAnswers((a) => {
      const next = { ...a };
      if (value === null || (Array.isArray(value) && !value.length)) delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const save = async (nextStep: number) => {
    if (!slot || !dirty.current) return;
    await api.saveDraft(slot, answers, nextStep);
    dirty.current = false;
    setSavedAt(new Date().toISOString());
  };

  const go = async (to: number) => {
    setBusy(true);
    try {
      await save(to);
      setStep(to);
      window.scrollTo({ top: 0 });
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    setBusy(true);
    try {
      await save(step);
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  const t = textFor(ctx);

  // After a first attempt to submit, the list of open questions follows the answers: a fixed answer drops off
  // at once, instead of staying red until the next attempt.
  const checked = missing.length > 0;
  React.useEffect(() => {
    if (checked) setMissing(missingFields(form, answers, data.hazards, today(), t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers]);

  const submit = async () => {
    // Checked here first, in the supplier's language; the server checks again.
    const local = missingFields(form, answers, data.hazards, today(), t);
    if (local.length) {
      setMissing(local);
      setStep(local[0].step);
      window.scrollTo({ top: 0 });
      return;
    }
    setBusy(true);
    try {
      const r = slot ? await api.submitForm(slot, answers) : await api.saveProfile(answers);
      if (r.missing?.length) {
        setMissing(r.missing);
        setStep(r.missing[0].step);
        window.scrollTo({ top: 0 });
        return;
      }
      if (r.error) {
        toast.error(tr(r.error));
        return;
      }
      toast.success(
        slot ? tr("Thank you. {name} will review the document.", { name: org }) : tr("Company details saved"),
      );
      dirty.current = false;
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  // Answers of another article with the same form, to start from.
  const copySources =
    target.kind === "document" && target.article
      ? data.articles.filter((a) => {
          if (a.id === target.article!.id) return false;
          const s = { type_key: target.type.key, article_id: a.id };
          return (
            data.drafts.some((d) => sameSlot(d, s)) ||
            data.documents.some((d) => sameSlot(d, s) && d.form_data)
          );
        })
      : [];
  const copyFrom = (articleId: string) => {
    if (target.kind !== "document") return;
    const s = { type_key: target.type.key, article_id: articleId };
    const draft = data.drafts.find((d) => sameSlot(d, s));
    const doc = data.documents
      .filter((d) => sameSlot(d, s) && d.form_data)
      .sort((a, b) => b.version - a.version)[0];
    const from = draft?.data ?? (doc?.form_data as FormData | undefined);
    if (!from) return;
    dirty.current = true;
    setAnswers(carryOver(from));
    setStep(0);
    toast.success(tr("Answers copied. Check them for this article."));
  };

  const stepMissing = new Set(missing.filter((m) => m.step === step).map((m) => m.label));
  const current = form.steps[step];
  const missingSteps = new Set(missing.map((m) => m.step));
  const uploads =
    current.uploads && target.kind === "document" && holds(current.uploads.when, answers) ? (
      <StepUploads
        intro={t(current.uploads.intro)}
        keys={current.uploads.types}
        article={target.article}
        data={data}
        onUpload={onUpload}
      />
    ) : null;
  const uploadsAfter = current.uploads?.after;

  return (
    <div>
      <button
        type="button"
        onClick={() => void close()}
        className="mb-4 inline-flex items-center gap-1.5 text-[14px] text-primary"
        disabled={busy}
      >
        <ArrowLeft className="size-4" />
        {slot ? tr("Save and back to documents") : tr("Back to documents")}
      </button>
      <h1 className="font-display text-[28px] leading-tight md:text-[32px]">{t(form.title)}</h1>
      <p className="mt-1 text-[14px] text-muted">
        {[
          data.supplier.name,
          target.kind === "document" && target.article
            ? `${target.article.article_number} ${target.article.name}`
            : null,
          start.from ? tr("Starts from your answers in {version}", { version: start.from }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {copySources.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px]">
          <Copy className="size-4 text-muted" />
          <span className="text-muted">{tr("Copy answers from")}</span>
          <NativeSelect
            aria-label={tr("Copy answers from")}
            className="h-8 w-auto text-[13.5px]"
            value=""
            onChange={(e) => e.target.value && copyFrom(e.target.value)}
          >
            <option value="">{tr("Choose an article")}</option>
            {copySources.map((a) => (
              <option key={a.id} value={a.id}>
                {a.article_number} {a.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}

      {target.kind === "document" ? (
        <PrefillPanel
          form={form}
          typeKey={target.type.key}
          api={api}
          supplierId={data.supplier.id}
          t={t}
          onApply={(proposed) => {
            dirty.current = true;
            setAnswers((a) => ({ ...a, ...proposed }));
            setMissing([]);
          }}
        />
      ) : null}

      {form.steps.length > 1 ? (
        <ol className="mt-6 flex flex-wrap gap-1.5">
          {form.steps.map((s, i) => (
            <li key={s.key}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void go(i)}
                className={cn(
                  "rounded-full border px-3 py-1 text-[12.5px] transition-colors",
                  i === step
                    ? "border-primary bg-primary text-white"
                    : missingSteps.has(i)
                      ? "border-bad/50 text-bad"
                      : "border-line-strong text-muted hover:text-foreground",
                )}
              >
                {i + 1}. {t(s.title)}
              </button>
            </li>
          ))}
        </ol>
      ) : null}

      <section className="mt-6 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-5 md:px-6">
        <p className="text-[12.5px] font-medium uppercase tracking-wide text-muted">
          {tr("Step {n} of {total}", { n: step + 1, total: form.steps.length })}
        </p>
        <h2 className="mt-1 text-[19px] font-semibold">{t(current.title)}</h2>
        {current.intro ? <p className="mt-1 text-[14px] text-muted">{t(current.intro)}</p> : null}
        {stepMissing.size ? (
          <div className="mt-4 rounded-[var(--radius-control)] bg-bad-tint/40 px-3 py-2 text-[13.5px]">
            <p className="font-medium">
              {trn(
                stepMissing.size,
                "1 question on this step still needs an answer:",
                "{n} questions on this step still need an answer:",
              )}
            </p>
            <ul className="mt-1 list-disc pl-5">
              {[...stepMissing].map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-5">
          <StepFields
            step={current}
            d={answers}
            set={set}
            ctx={ctx}
            missing={stepMissing}
            after={uploadsAfter ? { field: uploadsAfter, content: uploads } : undefined}
          />
        </div>
        {uploadsAfter ? null : uploads}
      </section>

      {last && form.submitNote ? <p className="mt-4 text-[13.5px] text-muted">{t(form.submitNote)}</p> : null}
      {missing.length && missingSteps.size > 1 ? (
        <p className="mt-3 text-[13.5px] text-bad">
          {tr("Other steps also have open questions. They are marked red above.")}
        </p>
      ) : null}

      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-background/95 py-3 backdrop-blur">
        <span className="text-[12.5px] text-muted">
          {savedAt ? tr("Saved {time}", { time: formatDateTime(savedAt) }) : slot ? tr("Saved per step") : ""}
        </span>
        <div className="flex gap-2">
          {step > 0 ? (
            <Button variant="secondary" disabled={busy} onClick={() => void go(step - 1)}>
              <ArrowLeft />
              {tr("Previous")}
            </Button>
          ) : null}
          {last ? (
            <Button disabled={busy} onClick={() => void submit()}>
              <Send />
              {slot ? tr("Submit for review") : tr("Save")}
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => void go(step + 1)}>
              {tr("Next")}
              <ArrowRight />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Upload places of other documents of the same article within a step (for example PFAS results). */
function StepUploads({
  intro,
  keys,
  article,
  data,
  onUpload,
}: {
  intro: string;
  keys: string[];
  article: SupplierArticle | null;
  data: PortalData;
  onUpload: (t: { type: SupplierDocumentType; article: SupplierArticle | null }) => void;
}) {
  const dossier = buildDossier(
    data.supplier as Supplier,
    data.types,
    data.articles,
    data.documents,
    today(),
    data.studyFor,
  );
  const slots = (
    article
      ? (dossier.articleSlots.find((a) => a.article.id === article.id)?.slots ?? [])
      : dossier.supplierSlots
  ).filter((s) => keys.includes(s.type.key));
  if (!slots.length) return null;
  return (
    <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-line-strong px-4 py-3">
      <p className="text-[13.5px] text-muted">{intro}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {slots.map((s) => (
          <li key={s.type.key} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 text-[14px] font-medium">{tr(s.type.name)}</span>
            {s.latest ? (
              <StatusPill
                tone={
                  s.latest.status === "rejected" ? "bad" : s.latest.status === "approved" ? "good" : "primary"
                }
              >
                {`v${s.latest.version}`}
              </StatusPill>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => onUpload({ type: s.type, article })}>
              <Upload />
              {s.latest ? tr("New version") : tr("Upload")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Pre-filling from a document the supplier already has: AI proposes answers, the supplier ticks which to use.
 * Declarations, signatures and files are never proposed (prefillTargets).
 */
function PrefillPanel({
  form,
  typeKey,
  api,
  supplierId,
  t,
  onApply,
}: {
  form: FormDefinition;
  typeKey: string;
  api: PortalFormApi;
  supplierId: string;
  t: (s: string | undefined) => string;
  onApply: (answers: FormData) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [proposals, setProposals] = React.useState<NonNullable<PrefillResult["proposals"]> | null>(null);
  const [chosen, setChosen] = React.useState<Set<string>>(new Set());
  const targets = React.useMemo(() => prefillTargets(form), [form]);
  const labelOf = (key: string) =>
    (targets.find((x) => x.key === key)?.label ?? key)
      .split(": ")
      .map((p) => t(p))
      .join(": ");
  const show = (v: string | string[]) => (Array.isArray(v) ? v.map((x) => t(x)).join(", ") : t(v));

  const read = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setProposals(null);
    try {
      const path = await api.upload(supplierId, file);
      const r = await api.prefill(typeKey, path);
      if (r.error) setError(tr(r.error));
      else {
        setProposals(r.proposals ?? []);
        setChosen(new Set((r.proposals ?? []).map((p) => p.key)));
      }
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Sparkles className="size-4 text-primary" />
        <p className="min-w-0 flex-1 text-[13.5px] text-muted">
          {tr("Already have this information in a document? Let it be read and check the proposed answers.")}
        </p>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong px-3 py-1.5 text-[13.5px] hover:border-primary/50">
          <Upload className="size-4 text-primary" />
          {busy ? tr("Reading the document…") : tr("Choose a document")}
          <input
            type="file"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void read(f);
            }}
          />
        </label>
      </div>
      {error ? <p className="mt-2 text-[13px] text-bad">{error}</p> : null}
      {proposals ? (
        proposals.length ? (
          <div className="mt-3">
            <p className="text-[13.5px] font-medium">
              {tr("{n} answers found. Untick what is not right, then apply.", { n: proposals.length })}
            </p>
            <ul className="mt-2 max-h-80 overflow-y-auto rounded-[var(--radius-control)] border border-line">
              {proposals.map((p) => (
                <li
                  key={p.key}
                  className="flex items-start gap-2.5 border-b border-line px-3 py-2 last:border-b-0"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    aria-label={labelOf(p.key)}
                    checked={chosen.has(p.key)}
                    onChange={(e) => {
                      const next = new Set(chosen);
                      if (e.target.checked) next.add(p.key);
                      else next.delete(p.key);
                      setChosen(next);
                    }}
                  />
                  <div className="min-w-0 text-[13.5px]">
                    <p className="text-muted">{labelOf(p.key)}</p>
                    <p className="font-medium">{show(p.value)}</p>
                    {p.quote ? <p className="text-[12.5px] italic text-faint">“{p.quote}”</p> : null}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                disabled={!chosen.size}
                onClick={() => {
                  const out: FormData = {};
                  for (const p of proposals) if (chosen.has(p.key)) out[p.key] = p.value;
                  onApply(out);
                  setProposals(null);
                  toast.success(tr("Answers applied. Check every step before you submit."));
                }}
              >
                {tr("Apply chosen answers")}
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setProposals(null)}>
                {tr("Cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[13.5px] text-muted">{tr("No answers found in this document.")}</p>
        )
      ) : null}
    </div>
  );
}
