// Filling in a form in the supplier portal: step by step, every step kept as a draft, checked on submit
// (and again on the server). A new version starts from the previous answers; an article form can copy the
// answers of another article. Company details are the same engine, saved on the supplier.
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { carryOver, orgText, type FormData, type FormDefinition, type Missing } from "@/domain/forms/engine";
import type { SupplierArticle, SupplierDocumentType } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { StepFields, type FormContext } from "@/modules/forms/form-fields";
import type { FormSlot, PortalData, SubmitFormResult } from "./api";

export interface PortalFormApi {
  upload(supplierId: string, file: File): Promise<string>;
  fileUrl(path: string): Promise<string>;
  saveDraft(slot: FormSlot, data: FormData, step: number): Promise<void>;
  submitForm(slot: FormSlot, data: FormData): Promise<SubmitFormResult>;
  saveProfile(data: FormData): Promise<SubmitFormResult>;
}

export type FormTarget =
  | { kind: "document"; type: SupplierDocumentType; article: SupplierArticle | null; form: FormDefinition }
  | { kind: "company"; form: FormDefinition };

const sameSlot = (a: { type_key: string; article_id: string | null }, b: FormSlot) =>
  a.type_key === b.type_key && (a.article_id ?? null) === b.article_id;

/** Where a form starts: the draft, else the previous version, else the company's known details. */
function startingPoint(
  target: FormTarget,
  data: PortalData,
): { answers: FormData; step: number; from: string | null } {
  if (target.kind === "company")
    return { answers: { ...(data.supplier.profile ?? {}) }, step: 0, from: null };
  const slot = { type_key: target.type.key, article_id: target.article?.id ?? null };
  const draft = data.drafts.find((d) => sameSlot(d, slot));
  if (draft) return { answers: { ...draft.data }, step: draft.step, from: null };
  const previous = data.documents
    .filter((d) => sameSlot(d, slot) && d.form_data)
    .sort((a, b) => b.version - a.version)[0];
  if (previous)
    return { answers: carryOver(previous.form_data as FormData), step: 0, from: `v${previous.version}` };
  const answers: FormData = {};
  if (target.form.key === "supplier_specification" && data.linkedGroups.length)
    answers.productgroepen = data.linkedGroups;
  return { answers, step: 0, from: null };
}

export function PortalForm({
  target,
  data,
  api,
  onClose,
}: {
  target: FormTarget;
  data: PortalData;
  api: PortalFormApi;
  onClose: () => void;
}) {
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
    productGroups: data.productGroups,
    hazards: data.hazards,
    upload: (f) => api.upload(data.supplier.id, f),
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

  const submit = async () => {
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
      <h1 className="font-display text-[28px] leading-tight md:text-[32px]">{orgText(form.title, org)}</h1>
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
                {i + 1}. {s.title}
              </button>
            </li>
          ))}
        </ol>
      ) : null}

      <section className="mt-6 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-5 md:px-6">
        <p className="text-[12.5px] font-medium uppercase tracking-wide text-muted">
          {tr("Step {n} of {total}", { n: step + 1, total: form.steps.length })}
        </p>
        <h2 className="mt-1 text-[19px] font-semibold">{current.title}</h2>
        {current.intro ? <p className="mt-1 text-[14px] text-muted">{orgText(current.intro, org)}</p> : null}
        {stepMissing.size ? (
          <div className="mt-4 rounded-[var(--radius-control)] bg-bad-tint/40 px-3 py-2 text-[13.5px]">
            <p className="font-medium">{tr("Still to fill in on this step:")}</p>
            <ul className="mt-1 list-disc pl-5">
              {[...stepMissing].map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-5">
          <StepFields step={current} d={answers} set={set} ctx={ctx} missing={stepMissing} />
        </div>
      </section>

      {last && form.submitNote ? (
        <p className="mt-4 text-[13.5px] text-muted">{orgText(form.submitNote, org)}</p>
      ) : null}
      {missing.length && missingSteps.size > 1 ? (
        <p className="mt-3 text-[13.5px] text-bad">
          {tr("Other steps still have open questions; they are marked red above.")}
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
