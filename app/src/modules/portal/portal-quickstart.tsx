// Portal: quick start with existing documents (from Jan Posthumus' snel starten). The supplier uploads up to
// ten documents and gives the website; AI proposes answers for the company details and the specification
// (/api/portal-quickstart). The supplier ticks what to take over; that goes into the drafts of those forms,
// so nothing is submitted until the supplier checks the form and signs.
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { COMPANY_FORM, STANDARD_FORMS } from "@/domain/forms/standard";
import type { FormData } from "@/domain/forms/engine";
import { formatBytes } from "@/modules/documents/file-view";
import { MAX_FILE_BYTES } from "@/data/repo";
import { textFor } from "@/modules/forms/form-fields";
import { tr, trn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { PortalData, QuickStartResult } from "./api";
import { COMPANY_SLOT, startingPoint, type PortalFormApi } from "./portal-form";

export interface QuickStartApi extends PortalFormApi {
  quickStart(paths: string[], website: string): Promise<QuickStartResult>;
}

type Proposal = NonNullable<QuickStartResult["proposals"]>[number];

export function QuickStart({ data, api, locale }: { data: PortalData; api: QuickStartApi; locale: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(() => Object.keys(data.supplier.profile ?? {}).length === 0);
  const [files, setFiles] = React.useState<File[]>([]);
  const [website, setWebsite] = React.useState("");
  const [busy, setBusy] = React.useState<"read" | "apply" | null>(null);
  const [result, setResult] = React.useState<{
    proposals: Proposal[];
    specTypeKey: string | null;
    pages: number;
  } | null>(null);
  const [chosen, setChosen] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<string | null>(null);
  const t = textFor({ org: data.organization.name, locale });
  const id = (p: Proposal) => `${p.form}|${p.key}`;

  const read = async () => {
    setError(null);
    setBusy("read");
    try {
      const paths: string[] = [];
      for (const f of files) paths.push(await api.upload(data.supplier.id, f));
      const r = await api.quickStart(paths, website);
      if (r.error) throw new Error(r.error);
      const proposals = r.proposals ?? [];
      setResult({ proposals, specTypeKey: r.specTypeKey ?? null, pages: r.websitePages ?? 0 });
      setChosen(new Set(proposals.map(id)));
    } catch (e) {
      setError(tr(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!result) return;
    setBusy("apply");
    try {
      const pick = (form: string) =>
        Object.fromEntries(
          result.proposals.filter((p) => p.form === form && chosen.has(id(p))).map((p) => [p.key, p.value]),
        );
      const company = pick(COMPANY_FORM.key);
      if (Object.keys(company).length) {
        const base = startingPoint({ kind: "company", form: COMPANY_FORM }, data).answers;
        await api.saveDraft(COMPANY_SLOT, { ...base, ...company } as FormData, 0);
      }
      const spec = pick("supplier_specification");
      const type = result.specTypeKey ? data.types.find((x) => x.key === result.specTypeKey) : null;
      if (type && Object.keys(spec).length) {
        const start = startingPoint(
          { kind: "document", type, article: null, form: STANDARD_FORMS.supplier_specification },
          data,
        );
        await api.saveDraft(
          { type_key: type.key, article_id: null },
          { ...start.answers, ...spec } as FormData,
          start.step,
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      toast.success(tr("Taken over. Check the forms and complete them."));
      setResult(null);
      setFiles([]);
      setOpen(false);
    } catch (e) {
      setError(tr(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(null);
    }
  };

  const groups = result
    ? [
        { form: COMPANY_FORM.key, title: t(COMPANY_FORM.title) },
        { form: "supplier_specification", title: t(STANDARD_FORMS.supplier_specification.title) },
      ].filter((g) => result.proposals.some((p) => p.form === g.form))
    : [];

  return (
    <section className="mt-9 rounded-[var(--radius-panel)] border border-line bg-surface">
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left md:px-5"
        onClick={() => setOpen((o) => !o)}
      >
        <Sparkles className="size-5 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{tr("Quick start with your existing documents")}</p>
          <p className="text-[13.5px] text-muted">
            {tr("We read them and show which details they already cover. You choose what to take over.")}
          </p>
        </div>
        <ChevronDown className={cn("size-4 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="border-t border-line px-4 py-4 md:px-5">
          {!result ? (
            <div className="flex flex-col gap-4">
              <Field
                label={tr("Documents that cover part of the details")}
                htmlFor="qs-files"
                hint={tr(
                  "For example certificates (FSSC 22000, BRC, IFS, Skal), statements, a chamber of commerce extract and questionnaires you filled in before, also for another customer. At most 10 files.",
                )}
              >
                <input
                  id="qs-files"
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.txt"
                  className="text-[14px]"
                  onChange={(e) => {
                    const list = [...(e.target.files ?? [])];
                    const ok = list.filter((f) => f.size <= MAX_FILE_BYTES).slice(0, 10);
                    if (ok.length < list.length) toast.info(tr("At most 10 files of up to 25 MB each."));
                    setFiles(ok);
                  }}
                />
              </Field>
              {files.length ? (
                <ul className="text-[13.5px] text-muted">
                  {files.map((f) => (
                    <li key={f.name}>
                      {f.name} · {formatBytes(f.size)}
                    </li>
                  ))}
                </ul>
              ) : null}
              <Field label={tr("Company website")} htmlFor="qs-site">
                <Input
                  id="qs-site"
                  inputMode="url"
                  placeholder="www.uwbedrijf.nl"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </Field>
              {error ? <p className="text-[13.5px] text-bad">{error}</p> : null}
              <Button
                className="self-start"
                disabled={busy !== null || (!files.length && !website.trim())}
                onClick={() => void read()}
              >
                {busy === "read" ? tr("Reading…") : tr("Read")}
              </Button>
            </div>
          ) : result.proposals.length ? (
            <div className="flex flex-col gap-4">
              <p className="text-[14px]">
                {trn(result.proposals.length, "{n} answer found.", "{n} answers found.")}{" "}
                {tr("Untick what is not right, then take over. Nothing is sent yet.")}
              </p>
              {groups.map((g) => (
                <div key={g.form}>
                  <p className="mb-1.5 text-[13px] font-semibold uppercase tracking-wide text-muted">
                    {g.title}
                  </p>
                  <ul className="flex flex-col gap-2">
                    {result.proposals
                      .filter((p) => p.form === g.form)
                      .map((p) => (
                        <li key={id(p)}>
                          <label className="flex items-start gap-2 text-[14px]">
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={chosen.has(id(p))}
                              onChange={(e) => {
                                const next = new Set(chosen);
                                if (e.target.checked) next.add(id(p));
                                else next.delete(id(p));
                                setChosen(next);
                              }}
                            />
                            <span className="min-w-0">
                              <span className="text-muted">{t(p.label)}: </span>
                              {Array.isArray(p.value) ? p.value.map((v) => t(v)).join(", ") : t(p.value)}
                              {p.quote || p.source ? (
                                <span className="block text-[12.5px] text-faint">
                                  {[p.source, p.quote ? `“${p.quote}”` : null].filter(Boolean).join(": ")}
                                </span>
                              ) : null}
                            </span>
                          </label>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
              {error ? <p className="text-[13.5px] text-bad">{error}</p> : null}
              <div className="flex gap-2">
                <Button disabled={busy !== null || !chosen.size} onClick={() => void apply()}>
                  {busy === "apply" ? tr("Saving…") : tr("Take over")}
                </Button>
                <Button variant="quiet" onClick={() => setResult(null)}>
                  {tr("Cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[14px] text-muted">
                {tr("Nothing found that fills in a detail. Check the files or fill in the forms yourself.")}
              </p>
              <Button variant="quiet" className="self-start" onClick={() => setResult(null)}>
                {tr("Back")}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
