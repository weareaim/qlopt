// Rendering of online forms (src/domain/forms): filling in (portal) and reading (QA review, print).
// One component per field type; the definition decides what is shown, the engine decides when.
import * as React from "react";
import { Check, FileText, Paperclip, X } from "lucide-react";
import {
  HAZARD_CONTROL,
  HAZARD_FREQ,
  JN,
  ANALYSIS_CONTROL,
  YES,
  NO,
  hazardsFor,
  hz,
  list,
  orgText,
  rowChecked,
  usesAnalysis,
  val,
  visible,
  type Field,
  type FormData,
  type HazardRow,
  type Step,
} from "@/domain/forms/engine";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface FormContext {
  /** The customer's name, for {org} in texts. */
  org: string;
  /** Options for fields with optionsFrom: "product_groups". */
  productGroups: { id: string; code: string; name: string }[];
  hazards: HazardRow[];
  /** Uploads a file for a file field; returns its stored path. Absent when reading only. */
  upload?: (file: File) => Promise<string>;
  /** Opens a stored file. */
  openFile?: (path: string) => void;
}

type Change = (key: string, value: string | string[] | null) => void;

/** The file name of a stored path (<org>/<folder>/<random>/<name>). */
export const fileNameOf = (path: string) => path.split("/").pop() ?? path;

// ---------------------------------------------------------------------------
// Small controls
// ---------------------------------------------------------------------------

function Choice({
  options,
  value,
  onChange,
  name,
  readOnly,
}: {
  options: string[];
  value: string;
  onChange: (v: string | null) => void;
  name: string;
  readOnly?: boolean;
}) {
  const short = options.every((o) => o.length <= 22);
  return (
    <div role="radiogroup" aria-label={name} className={cn("flex gap-1.5", short ? "flex-wrap" : "flex-col")}>
      {options.map((o) => {
        const on = value === o;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={readOnly}
            // A second click clears the answer.
            onClick={() => onChange(on ? null : o)}
            className={cn(
              "flex min-h-9 items-center gap-2 rounded-[var(--radius-control)] border px-3 py-1.5 text-left text-[14px] transition-colors",
              on
                ? "border-primary bg-primary-tint/60 font-medium text-foreground"
                : "border-line-strong bg-surface text-foreground hover:border-primary/50",
              readOnly && "cursor-default",
            )}
          >
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                on ? "border-primary bg-primary" : "border-line-strong",
              )}
            >
              {on ? <span className="size-1.5 rounded-full bg-white" /> : null}
            </span>
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Tick({
  checked,
  onChange,
  children,
  readOnly,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
  readOnly?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={readOnly}
      onClick={() => onChange(!checked)}
      className={cn("flex items-start gap-2.5 text-left text-[14px]", readOnly && "cursor-default")}
    >
      <span
        className={cn(
          "mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border",
          checked ? "border-primary bg-primary text-white" : "border-line-strong bg-surface",
        )}
      >
        {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      <span>{children}</span>
    </button>
  );
}

function FileInput({
  value,
  onChange,
  ctx,
  label,
}: {
  value: string;
  onChange: (v: string | null) => void;
  ctx: FormContext;
  label: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  if (value)
    return (
      <div className="flex items-center gap-2 text-[14px]">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-primary"
          onClick={() => ctx.openFile?.(value)}
        >
          <FileText className="size-4" />
          {fileNameOf(value)}
        </button>
        {ctx.upload ? (
          <Button variant="quiet" size="sm" aria-label={tr("Remove")} onClick={() => onChange(null)}>
            <X />
          </Button>
        ) : null}
      </div>
    );
  if (!ctx.upload) return <span className="text-[14px] text-muted">{tr("No file")}</span>;
  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 py-1.5 text-[14px] hover:border-primary/50">
        <Paperclip className="size-4 text-primary" />
        {busy ? tr("Saving…") : tr("Add file")}
        <input
          type="file"
          className="hidden"
          aria-label={label}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setError(null);
            try {
              onChange(await ctx.upload!(f));
            } catch (err) {
              setError(err instanceof Error ? tr(err.message) : String(err));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error ? <p className="mt-1 text-[13px] text-bad">{error}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

function Label({ f, ctx, missing }: { f: Field; ctx: FormContext; missing?: boolean }) {
  return (
    <div className="mb-1.5">
      <p className={cn("text-[14px] font-semibold", missing && "text-bad")}>
        {orgText(f.label, ctx.org)}
        {"required" in f && f.required ? <span className="ml-0.5 text-bad">*</span> : null}
      </p>
      {"help" in f && f.help ? (
        <p className="mt-0.5 text-[13px] text-muted">{orgText(f.help, ctx.org)}</p>
      ) : null}
    </div>
  );
}

/** A single input for a field key (also used inside a matrix cell). */
function Input_({
  f,
  k,
  d,
  set,
  ctx,
  readOnly,
}: {
  f: Field;
  k: string;
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
}) {
  const v = val(d, k);
  switch (f.type) {
    case "radio":
      if (readOnly) return <ReadValue v={orgText(v, ctx.org)} />;
      return <Choice name={f.label} options={f.options} value={v} onChange={(x) => set(k, x)} />;
    case "checks": {
      const options =
        f.optionsFrom === "product_groups"
          ? ctx.productGroups.map((g) => ({ value: g.id, label: `${g.code} ${g.name}` }))
          : f.options.map((o) => ({ value: o, label: o }));
      const chosen = list(d, k);
      if (readOnly)
        return (
          <ReadValue
            v={options
              .filter((o) => chosen.includes(o.value))
              .map((o) => orgText(o.label, ctx.org))
              .join("\n")}
          />
        );
      return (
        <div className="flex flex-col gap-2">
          {options.map((o) => (
            <Tick
              key={o.value}
              readOnly={readOnly}
              checked={chosen.includes(o.value)}
              onChange={(on) => set(k, on ? [...chosen, o.value] : chosen.filter((x) => x !== o.value))}
            >
              {o.label}
            </Tick>
          ))}
          {!options.length ? <p className="text-[13.5px] text-muted">{tr("No options available.")}</p> : null}
        </div>
      );
    }
    case "check":
      return (
        <Tick readOnly={readOnly} checked={v === YES} onChange={(on) => set(k, on ? YES : null)}>
          {orgText(f.label, ctx.org)}
        </Tick>
      );
    case "file":
      return (
        <FileInput
          value={v}
          label={f.label}
          ctx={readOnly ? { ...ctx, upload: undefined } : ctx}
          onChange={(x) => set(k, x)}
        />
      );
    case "textarea":
      return readOnly ? (
        <ReadValue v={v} />
      ) : (
        <Textarea rows={3} value={v} aria-label={f.label} onChange={(e) => set(k, e.target.value)} />
      );
    case "text":
    case "email":
    case "tel":
    case "date":
    case "number":
      if (readOnly) return <ReadValue v={f.type === "date" && v ? formatDate(v) : v} unit={f.unit} />;
      return (
        <div className="flex items-center gap-2">
          <Input
            type={f.type === "number" ? "text" : f.type}
            inputMode={f.type === "number" ? "decimal" : undefined}
            value={v}
            aria-label={f.label}
            onChange={(e) => set(k, e.target.value)}
            className={f.type === "date" || f.type === "number" ? "max-w-48" : undefined}
          />
          {f.unit ? <span className="text-[13.5px] text-muted">{f.unit}</span> : null}
        </div>
      );
    default:
      return null;
  }
}

function ReadValue({ v, unit }: { v: string; unit?: string }) {
  return v ? (
    <p className="whitespace-pre-wrap text-[14px]">
      {v}
      {unit ? ` ${unit}` : ""}
    </p>
  ) : (
    <p className="text-[14px] text-faint">{tr("Not filled in")}</p>
  );
}

function Matrix({
  f,
  d,
  set,
  ctx,
  readOnly,
  missing,
}: {
  f: Extract<Field, { type: "matrix" }>;
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  missing: Set<string>;
}) {
  return (
    <div className="flex flex-col gap-2">
      {f.rows.map((r) => {
        const prefix = `${f.key}.${r.key}`;
        const ticked = f.rowCheck ? rowChecked(d, f.key, r.key, f.rowCheck) : true;
        if (readOnly && f.rowCheck && !ticked) return null;
        const cols = f.cols.filter((c) => c.key !== f.rowCheck && visible(c, d, prefix));
        const bad = missing.has(`${f.label}: ${r.label}`) || missing.has(`${f.label}: ${r.label}, namelijk`);
        return (
          <div
            key={r.key}
            className={cn(
              "rounded-[var(--radius-control)] border px-3 py-2.5",
              bad ? "border-bad/50 bg-bad-tint/20" : "border-line bg-surface",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              {f.rowCheck ? (
                <Tick
                  readOnly={readOnly}
                  checked={ticked}
                  onChange={(on) => set(`${prefix}.${f.rowCheck}`, on ? YES : null)}
                >
                  <span className="font-medium">{r.label}</span>
                </Tick>
              ) : (
                <p className="text-[14px] font-medium">{r.label}</p>
              )}
            </div>
            {r.help ? <p className="mt-0.5 text-[12.5px] text-muted">{r.help}</p> : null}
            {ticked && r.other ? (
              <div className="mt-2">
                <Input_
                  f={{ type: "text", key: "omschrijving", label: tr("Namely") }}
                  k={`${prefix}.omschrijving`}
                  d={d}
                  set={set}
                  ctx={ctx}
                  readOnly={readOnly}
                />
              </div>
            ) : null}
            {ticked && cols.length ? (
              <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {cols.map((c) =>
                  c.type === "info" ? null : (
                    <div
                      key={c.key}
                      className={
                        c.type === "radio" && "options" in c && c.options.some((o) => o.length > 22)
                          ? "sm:col-span-2"
                          : undefined
                      }
                    >
                      <p className="mb-1 text-[12.5px] font-medium text-muted">
                        {c.label}
                        {"required" in c && c.required ? <span className="ml-0.5 text-bad">*</span> : null}
                      </p>
                      <Input_ f={c} k={`${prefix}.${c.key}`} d={d} set={set} ctx={ctx} readOnly={readOnly} />
                    </div>
                  ),
                )}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function Hazards({
  f,
  d,
  set,
  ctx,
  readOnly,
  missing,
}: {
  f: Extract<Field, { type: "hazards" }>;
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  missing: Set<string>;
}) {
  const rows = hazardsFor(d, ctx.hazards);
  if (!rows.length)
    return (
      <p className="text-[14px] text-muted">
        {tr("Choose the product groups first; the hazards of those groups appear here.")}
      </p>
    );
  const groups = [...new Set(rows.map((r) => r.groupName))];
  const pick = (k: string, options: string[]) =>
    readOnly ? (
      <ReadValue v={val(d, k)} />
    ) : (
      <Choice name={k} options={options} value={val(d, k)} onChange={(x) => set(k, x)} />
    );
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 text-[13.5px] font-semibold text-muted">{g}</p>
          <div className="flex flex-col gap-2">
            {rows
              .filter((r) => r.groupName === g)
              .map((h) => {
                const free = h.group === "overige";
                const name = free ? val(d, hz(h.id, "naam")) : h.name;
                if (readOnly && free && !name) return null;
                const risk = val(d, hz(h.id, "risico"));
                const bad = [...missing].some((m) => m.startsWith(`${h.groupName}: ${name} (`));
                return (
                  <div
                    key={h.id}
                    className={cn(
                      "rounded-[var(--radius-control)] border px-3 py-2.5",
                      bad ? "border-bad/50 bg-bad-tint/20" : "border-line bg-surface",
                    )}
                  >
                    {free ? (
                      <Input_
                        f={{ type: "text", key: "naam", label: tr("Hazard") }}
                        k={hz(h.id, "naam")}
                        d={d}
                        set={set}
                        ctx={ctx}
                        readOnly={readOnly}
                      />
                    ) : (
                      <p className="text-[14px] font-medium">{h.name}</p>
                    )}
                    {!free || name ? (
                      <div className="mt-2 flex flex-col gap-2.5">
                        <div>
                          <p className="mb-1 text-[12.5px] font-medium text-muted">Reëel risico?</p>
                          {pick(hz(h.id, "risico"), JN)}
                        </div>
                        {risk === NO ? (
                          <div>
                            <p className="mb-1 text-[12.5px] font-medium text-muted">Onderbouwing</p>
                            <Input_
                              f={{ type: "textarea", key: "o", label: "Onderbouwing" }}
                              k={hz(h.id, "onderbouwing")}
                              d={d}
                              set={set}
                              ctx={ctx}
                              readOnly={readOnly}
                            />
                          </div>
                        ) : null}
                        {risk === YES ? (
                          <div>
                            <p className="mb-1 text-[12.5px] font-medium text-muted">Beheersing</p>
                            <Input_
                              f={{ type: "checks", key: "b", label: "Beheersing", options: HAZARD_CONTROL }}
                              k={hz(h.id, "beheersing")}
                              d={d}
                              set={set}
                              ctx={ctx}
                              readOnly={readOnly}
                            />
                            {list(d, hz(h.id, "beheersing")).includes("Anders") ? (
                              <div className="mt-2">
                                <Input_
                                  f={{ type: "text", key: "ba", label: "Andere beheersing" }}
                                  k={hz(h.id, "beheersing_anders")}
                                  d={d}
                                  set={set}
                                  ctx={ctx}
                                  readOnly={readOnly}
                                />
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        {usesAnalysis(d, h.id) ? (
                          <>
                            <div>
                              <p className="mb-1 text-[12.5px] font-medium text-muted">Frequentie analyses</p>
                              {pick(hz(h.id, "frequentie"), HAZARD_FREQ)}
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <p className="mb-1 text-[12.5px] font-medium text-muted">
                                  Recente analyse-uitslag
                                </p>
                                <Input_
                                  f={{ type: "file", key: "a", label: "Analyse-uitslag" }}
                                  k={hz(h.id, "analyse")}
                                  d={d}
                                  set={set}
                                  ctx={ctx}
                                  readOnly={readOnly}
                                />
                              </div>
                              <div>
                                <p className="mb-1 text-[12.5px] font-medium text-muted">Datum analyse</p>
                                <Input_
                                  f={{ type: "date", key: "ad", label: "Datum analyse" }}
                                  k={hz(h.id, "analyse_datum")}
                                  d={d}
                                  set={set}
                                  ctx={ctx}
                                  readOnly={readOnly}
                                />
                              </div>
                            </div>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </div>
      ))}
      <p className="text-[12.5px] text-muted">
        Beheersing met analyses: {ANALYSIS_CONTROL.join(" of ").toLowerCase()}.
      </p>
    </div>
  );
}

/** The fields of one step: filling in (set given) or reading (readOnly). */
export function StepFields({
  step,
  d,
  set,
  ctx,
  readOnly,
  missing = new Set(),
}: {
  step: Step;
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  missing?: Set<string>;
}) {
  return (
    <div className="flex flex-col gap-6">
      {step.fields.map((f) => {
        if (!visible(f, d)) return null;
        if (f.type === "info")
          return (
            <div key={f.key} className="rounded-[var(--radius-panel)] bg-primary-tint/40 px-4 py-3">
              <p className="text-[14px] font-semibold">{orgText(f.label, ctx.org)}</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-muted">
                {f.text.map((t, i) => (
                  <li key={i}>{orgText(t, ctx.org)}</li>
                ))}
              </ul>
            </div>
          );
        const bad = [...missing].some((m) => m === f.label || m.startsWith(`${f.label}:`));
        return (
          <div key={f.key} id={`field-${f.key}`}>
            {f.type === "check" ? (
              <div className={cn(bad && "rounded-[var(--radius-control)] bg-bad-tint/30 p-2")}>
                <Input_ f={f} k={f.key} d={d} set={set} ctx={ctx} readOnly={readOnly} />
                {f.help ? (
                  <p className="mt-1 pl-7 text-[13px] text-muted">{orgText(f.help, ctx.org)}</p>
                ) : null}
              </div>
            ) : (
              <>
                <Label f={f} ctx={ctx} missing={bad} />
                {f.type === "matrix" ? (
                  <Matrix f={f} d={d} set={set} ctx={ctx} readOnly={readOnly} missing={missing} />
                ) : f.type === "hazards" ? (
                  <Hazards f={f} d={d} set={set} ctx={ctx} readOnly={readOnly} missing={missing} />
                ) : (
                  <Input_ f={f} k={f.key} d={d} set={set} ctx={ctx} readOnly={readOnly} />
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A whole form to read: every step with its answers (QA review, print). */
export function FormAnswers({ steps, d, ctx }: { steps: Step[]; d: FormData; ctx: FormContext }) {
  return (
    <div className="flex flex-col gap-8">
      {steps.map((s) => (
        <section key={s.key} className="break-inside-avoid-page">
          <h3 className="mb-3 border-b border-line pb-1.5 text-[16px] font-semibold">{s.title}</h3>
          <StepFields step={s} d={d} set={() => {}} ctx={ctx} readOnly />
        </section>
      ))}
    </div>
  );
}
