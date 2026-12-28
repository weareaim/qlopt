// Rendering of online forms (src/domain/forms): filling in (portal) and reading (QA review, print).
// One component per field type; the definition decides what is shown, the engine decides when.
// Texts go through the reader's language (src/domain/forms/en.ts); stored values stay as defined (Dutch).
import * as React from "react";
import { Check, FileText, Paperclip, X } from "lucide-react";
import {
  ANALYSES,
  HAZARD_CONTROL,
  HAZARD_FREQ,
  JN,
  NO,
  YES,
  analysisDate,
  analysisFile,
  analysisGroup,
  hazardsFor,
  hz,
  list,
  invalidValue,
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
import { formText } from "@/domain/forms/en";
import { CHAIN, chainAnswers, type ChainCertificateRead } from "@/domain/forms/standard";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { CountrySelect } from "@/components/ui/country-select";
import { EmailSuggestion } from "@/components/app/form";
import { countryLabel } from "@/domain/countries";
import { normalizeEmail } from "@/domain/email";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface FormContext {
  /** The customer's name, for {org} in texts. */
  org: string;
  /** Language of the form texts for this reader ("nl" as written, "en" from src/domain/forms/en.ts). */
  locale?: string;
  /** Options for fields with optionsFrom: "product_groups". */
  productGroups: { id: string; code: string; name: string }[];
  hazards: HazardRow[];
  /** Uploads a file for a file field; returns its stored path. Absent when reading only. */
  upload?: (file: File) => Promise<string>;
  /** Reads an uploaded chain assurance certificate with AI. Absent when reading only. */
  readCertificate?: (path: string) => Promise<{ error?: string; read?: ChainCertificateRead }>;
  /** Opens a stored file. */
  openFile?: (path: string) => void;
  /** Per form: the questions this organisation does not ask (form_settings). */
  hidden?: Record<string, string[]>;
}

type Change = (key: string, value: string | string[] | null) => void;

/** A form text for this reader: in their language, with the customer's name. */
export const textFor = (ctx: Pick<FormContext, "org" | "locale">) => (s: string | undefined) =>
  orgText(formText(s, ctx.locale ?? "nl"), ctx.org);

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
  label,
}: {
  options: string[];
  value: string;
  onChange: (v: string | null) => void;
  name: string;
  label: (o: string) => string;
}) {
  const short = options.every((o) => label(o).length <= 22);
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
            // A second click clears the answer.
            onClick={() => onChange(on ? null : o)}
            className={cn(
              "flex min-h-9 items-center gap-2 rounded-[var(--radius-control)] border px-3 py-1.5 text-left text-[14px] transition-colors",
              on
                ? "border-primary bg-primary-tint/60 font-medium text-foreground"
                : "border-line-strong bg-surface text-foreground hover:border-primary/50",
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
            {label(o)}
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

function UploadButton({
  label,
  ctx,
  onUploaded,
  text,
}: {
  label: string;
  ctx: FormContext;
  onUploaded: (path: string) => void;
  text?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 py-1.5 text-[14px] hover:border-primary/50">
        <Paperclip className="size-4 text-primary" />
        {busy ? tr("Saving…") : (text ?? tr("Add file"))}
        <input
          type="file"
          className="hidden"
          aria-label={label}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            setError(null);
            try {
              onUploaded(await ctx.upload!(f));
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
  return <UploadButton label={label} ctx={ctx} onUploaded={onChange} />;
}

/**
 * Certificate of a chain assurance system: after the upload AI fills in scope and expiry date below it.
 * Removing the file also clears those two: they belong to that certificate.
 */
function CertificateInput({
  d,
  set,
  ctx,
  label,
}: {
  d: FormData;
  set: Change;
  ctx: FormContext;
  label: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<{ tone: "good" | "warn"; text: string } | null>(null);
  const answers = React.useRef(d);
  answers.current = d;
  const change = async (path: string | null) => {
    setNote(null);
    set(CHAIN.file, path);
    if (!path) {
      set(CHAIN.scope, null);
      set(CHAIN.until, null);
      return;
    }
    if (!ctx.readCertificate) return;
    setBusy(true);
    try {
      const { read, error } = await ctx.readCertificate(path);
      // Another choice or file in the meantime: this result no longer belongs here.
      if (val(answers.current, CHAIN.file) !== path) return;
      if (!read) throw new Error(error ?? "The document could not be read. Try again.");
      if (!read.matches) {
        setNote({
          tone: "warn",
          text: tr(
            "This does not look like a certificate of a chain assurance system. Check the file, or fill in the scope and expiry date yourself.",
          ),
        });
        return;
      }
      for (const [k, v] of Object.entries(chainAnswers(read, answers.current))) set(k, v);
      const from = [read.system, read.holder].filter(Boolean).join(", ");
      setNote(
        read.scope && read.valid_until
          ? {
              tone: "good",
              text: tr("Read from the certificate ({from}). Check the scope and expiry date below.", {
                from,
              }),
            }
          : {
              tone: "warn",
              text: tr("Not everything is on the certificate ({from}). Fill in what is still empty below.", {
                from,
              }),
            },
      );
    } catch (e) {
      setNote({
        tone: "warn",
        text: `${tr(e instanceof Error ? e.message : String(e))} ${tr("The file is saved. Fill in the scope and expiry date yourself.")}`,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <FileInput value={val(d, CHAIN.file)} label={label} ctx={ctx} onChange={(x) => void change(x)} />
      <div aria-live="polite">
        {busy ? (
          <p className="mt-1.5 text-[13px] text-muted">{tr("Reading the document…")}</p>
        ) : note ? (
          <p className={cn("mt-1.5 text-[13px]", note.tone === "good" ? "text-good" : "text-warn")}>
            {note.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

function Label({ f, ctx, missing }: { f: Field; ctx: FormContext; missing?: boolean }) {
  const t = textFor(ctx);
  return (
    <div className="mb-1.5">
      <p className={cn("text-[14px] font-semibold", missing && "text-bad")}>
        {t(f.label)}
        {"required" in f && f.required ? <span className="ml-0.5 text-bad">*</span> : null}
      </p>
      {"help" in f && f.help ? <p className="mt-0.5 text-[13px] text-muted">{t(f.help)}</p> : null}
    </div>
  );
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
  const t = textFor(ctx);
  const v = val(d, k);
  switch (f.type) {
    case "radio":
      if (readOnly) return <ReadValue v={v ? t(v) : ""} />;
      return <Choice name={t(f.label)} options={f.options} value={v} label={t} onChange={(x) => set(k, x)} />;
    case "checks": {
      const options =
        f.optionsFrom === "product_groups"
          ? ctx.productGroups.map((g) => ({ value: g.id, label: `${g.code} ${g.name}` }))
          : f.options.map((o) => ({ value: o, label: t(o) }));
      const chosen = list(d, k);
      if (readOnly)
        return (
          <ReadValue
            v={options
              .filter((o) => chosen.includes(o.value))
              .map((o) => o.label)
              .join("\n")}
          />
        );
      return (
        <div className="flex flex-col gap-2">
          {options.map((o) => (
            <Tick
              key={o.value}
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
          {t(f.label)}
        </Tick>
      );
    case "file":
      if (f.reads === "chain_certificate" && !readOnly && ctx.upload)
        return <CertificateInput d={d} set={set} ctx={ctx} label={t(f.label)} />;
      return (
        <FileInput
          value={v}
          label={t(f.label)}
          ctx={readOnly ? { ...ctx, upload: undefined } : ctx}
          onChange={(x) => set(k, x)}
        />
      );
    case "textarea":
      return readOnly ? (
        <ReadValue v={v} />
      ) : (
        <Textarea rows={3} value={v} aria-label={t(f.label)} onChange={(e) => set(k, e.target.value)} />
      );
    case "country":
      if (readOnly) return <ReadValue v={countryLabel(v, ctx.locale ?? "nl")} />;
      return (
        <CountrySelect
          value={v}
          locale={ctx.locale ?? "nl"}
          aria-label={t(f.label)}
          onValue={(x) => set(k, x)}
        />
      );
    case "text":
    case "email":
    case "tel":
    case "date":
    case "number":
      if (readOnly)
        return (
          <ReadValue v={f.type === "date" && v ? formatDate(v) : v} unit={f.unit ? t(f.unit) : undefined} />
        );
      return <TextInput f={f} k={k} v={v} set={set} ctx={ctx} />;
    default:
      return null;
  }
}

/**
 * A typed answer. Says right away, when leaving the field, if an email address, date or number cannot be
 * accepted, instead of only at submitting. Email addresses are stored trimmed and in lower case.
 */
function TextInput({
  f,
  k,
  v,
  set,
  ctx,
}: {
  f: Extract<Field, { unit?: string }>;
  k: string;
  v: string;
  set: Change;
  ctx: FormContext;
}) {
  const t = textFor(ctx);
  const [touched, setTouched] = React.useState(false);
  const problem = touched ? invalidValue(f, v) : null;
  const id = `ff-${k}`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type={f.type === "number" ? "text" : f.type}
          inputMode={
            f.type === "number"
              ? "decimal"
              : f.type === "email"
                ? "email"
                : f.type === "tel"
                  ? "tel"
                  : undefined
          }
          autoComplete={f.type === "email" ? "email" : f.type === "tel" ? "tel" : undefined}
          spellCheck={f.type === "email" ? false : undefined}
          autoCapitalize={f.type === "email" ? "none" : undefined}
          placeholder={
            f.placeholder ? t(f.placeholder) : f.type === "email" ? t("naam@bedrijf.nl") : undefined
          }
          value={v}
          aria-label={t(f.label)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-err` : undefined}
          onChange={(e) => set(k, e.target.value)}
          onBlur={() => {
            setTouched(true);
            if (f.type === "email" && v && v !== normalizeEmail(v)) set(k, normalizeEmail(v));
          }}
          className={f.type === "date" || f.type === "number" ? "max-w-48" : undefined}
        />
        {f.unit ? <span className="text-[13.5px] text-muted">{t(f.unit)}</span> : null}
      </div>
      {problem ? (
        <p id={`${id}-err`} role="alert" className="text-[13px] text-bad">
          {f.type === "email" ? t("Vul een e-mailadres in zoals naam@bedrijf.nl") : t(problem)}
        </p>
      ) : f.type === "email" ? (
        <EmailSuggestion value={v} onAccept={(x) => set(k, x)} />
      ) : null}
    </div>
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
  const t = textFor(ctx);
  return (
    <div className="flex flex-col gap-2">
      {f.rows.map((r) => {
        const prefix = `${f.key}.${r.key}`;
        const ticked = f.rowCheck ? rowChecked(d, f.key, r.key, f.rowCheck) : true;
        if (readOnly && f.rowCheck && !ticked) return null;
        const cols = f.cols.filter((c) => c.key !== f.rowCheck && visible(c, d, prefix));
        const head = `${t(f.label)}: ${t(r.label)}`;
        const bad = missing.has(head) || missing.has(`${head}, ${t("namelijk")}`);
        return (
          <div
            key={r.key}
            className={cn(
              "rounded-[var(--radius-control)] border px-3 py-2.5",
              bad ? "border-bad/50 bg-bad-tint/20" : "border-line bg-surface",
            )}
          >
            {f.rowCheck ? (
              <Tick
                readOnly={readOnly}
                checked={ticked}
                onChange={(on) => set(`${prefix}.${f.rowCheck}`, on ? YES : null)}
              >
                <span className="font-medium">{t(r.label)}</span>
              </Tick>
            ) : (
              <p className="text-[14px] font-medium">{t(r.label)}</p>
            )}
            {r.help ? <p className="mt-0.5 text-[12.5px] text-muted">{t(r.help)}</p> : null}
            {ticked && r.other ? (
              <div className="mt-2">
                <Input_
                  f={{ type: "text", key: "omschrijving", label: "namelijk" }}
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
                        c.type === "radio" && c.options.some((o) => t(o).length > 22)
                          ? "sm:col-span-2"
                          : undefined
                      }
                    >
                      <p className="mb-1 text-[12.5px] font-medium text-muted">
                        {t(c.label)}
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

const newId = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Analysis results: uploaded once with a date and product group, then ticked at each hazard. */
function Analyses({
  d,
  set,
  ctx,
  readOnly,
  groups,
}: {
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  groups: { id: string; name: string }[];
}) {
  const t = textFor(ctx);
  const ids = list(d, ANALYSES);
  if (readOnly && !ids.length) return null;
  const add = (path: string) => {
    const id = newId();
    set(analysisFile(id), path);
    if (groups.length === 1) set(analysisGroup(id), groups[0].id);
    set(ANALYSES, [...ids, id]);
  };
  const remove = (id: string) => {
    set(
      ANALYSES,
      ids.filter((x) => x !== id),
    );
    set(analysisFile(id), null);
    set(analysisDate(id), null);
    set(analysisGroup(id), null);
  };
  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-primary-tint/20 px-3 py-3">
      <p className="text-[14px] font-semibold">{t("Analyse-uitslagen")}</p>
      {!readOnly ? (
        <p className="mt-0.5 text-[13px] text-muted">
          {t(
            "Upload een uitslag één keer en vink bij elk gevaar aan welke uitslag erbij hoort. Een uitslag geldt voor de gevaren van één productgroep en mag niet ouder zijn dan 6 maanden.",
          )}
        </p>
      ) : null}
      <div className="mt-2 flex flex-col gap-2">
        {ids.map((id) => (
          <div
            key={id}
            className="grid grid-cols-1 items-end gap-2 rounded-[var(--radius-control)] bg-surface px-3 py-2 sm:grid-cols-[1fr_10rem_12rem_auto]"
          >
            <button
              type="button"
              className="inline-flex items-center gap-1.5 truncate text-left text-[14px] text-primary"
              onClick={() => ctx.openFile?.(val(d, analysisFile(id)))}
            >
              <FileText className="size-4 shrink-0" />
              <span className="truncate">{fileNameOf(val(d, analysisFile(id)))}</span>
            </button>
            <div>
              <p className="mb-1 text-[12px] text-muted">{t("Datum analyse")}</p>
              {readOnly ? (
                <ReadValue v={val(d, analysisDate(id)) ? formatDate(val(d, analysisDate(id))) : ""} />
              ) : (
                <Input
                  type="date"
                  aria-label={t("Datum analyse")}
                  value={val(d, analysisDate(id))}
                  onChange={(e) => set(analysisDate(id), e.target.value)}
                />
              )}
            </div>
            <div>
              <p className="mb-1 text-[12px] text-muted">{t("Geldt voor productgroep")}</p>
              {readOnly ? (
                <ReadValue v={groups.find((g) => g.id === val(d, analysisGroup(id)))?.name ?? ""} />
              ) : (
                <NativeSelect
                  aria-label={t("Geldt voor productgroep")}
                  value={val(d, analysisGroup(id))}
                  onChange={(e) => set(analysisGroup(id), e.target.value || null)}
                >
                  <option value="" />
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </div>
            {!readOnly ? (
              <Button variant="quiet" size="sm" aria-label={tr("Remove")} onClick={() => remove(id)}>
                <X />
              </Button>
            ) : null}
          </div>
        ))}
        {!readOnly && ctx.upload ? (
          <UploadButton
            label={t("Uitslag toevoegen")}
            text={t("Uitslag toevoegen")}
            ctx={ctx}
            onUploaded={add}
          />
        ) : null}
      </div>
    </div>
  );
}

function Hazards({
  d,
  set,
  ctx,
  readOnly,
  missing,
}: {
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  missing: Set<string>;
}) {
  const t = textFor(ctx);
  const rows = hazardsFor(d, ctx.hazards);
  if (!rows.length)
    return (
      <p className="text-[14px] text-muted">
        {tr("Choose the product groups first; the hazards of those groups appear here.")}
      </p>
    );
  const groups = [
    ...new Map(
      rows.filter((r) => r.group !== "overige").map((r) => [r.group, { id: r.group, name: r.groupName }]),
    ).values(),
  ];
  const pick = (k: string, options: string[]) =>
    readOnly ? (
      <ReadValue v={val(d, k) ? t(val(d, k)) : ""} />
    ) : (
      <Choice name={k} options={options} value={val(d, k)} label={t} onChange={(x) => set(k, x)} />
    );
  const sub = (s: string) => <p className="mb-1 text-[12.5px] font-medium text-muted">{t(s)}</p>;
  const ids = list(d, ANALYSES);
  return (
    <div className="flex flex-col gap-4">
      {rows.some((h) => usesAnalysis(d, h.id)) || ids.length ? (
        <Analyses d={d} set={set} ctx={ctx} readOnly={readOnly} groups={groups} />
      ) : null}
      {[...new Set(rows.map((r) => r.group))].map((g) => {
        const inGroup = rows.filter((r) => r.group === g);
        const title = g === "overige" ? `${t("Overige")}: ${val(d, "overige_groep")}` : inGroup[0].groupName;
        return (
          <div key={g}>
            <p className="mb-2 text-[13.5px] font-semibold text-muted">{title}</p>
            <div className="flex flex-col gap-2">
              {inGroup.map((h) => {
                const free = h.group === "overige";
                const name = free ? val(d, hz(h.id, "naam")) : h.name;
                if (readOnly && free && !name) return null;
                const risk = val(d, hz(h.id, "risico"));
                const label = free ? `${title}: ${name}` : `${h.groupName}: ${h.name}`;
                const bad = [...missing].some((m) => m.startsWith(`${label} (`));
                const own = ids.filter((a) => val(d, analysisGroup(a)) === h.group);
                const linked = list(d, hz(h.id, "analyse"));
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
                        f={{ type: "text", key: "naam", label: "Gevaar" }}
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
                          {sub("Reëel risico?")}
                          {pick(hz(h.id, "risico"), JN)}
                        </div>
                        {risk === NO ? (
                          <div>
                            {sub("Onderbouwing")}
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
                            {sub("Beheersing")}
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
                              {sub("Frequentie analyses")}
                              {pick(hz(h.id, "frequentie"), HAZARD_FREQ)}
                            </div>
                            {!free ? (
                              <div>
                                {sub("Analyse-uitslag")}
                                {own.length ? (
                                  <div className="flex flex-col gap-1.5">
                                    {own
                                      .filter((a) => !readOnly || linked.includes(a))
                                      .map((a) => (
                                        <Tick
                                          key={a}
                                          readOnly={readOnly}
                                          checked={linked.includes(a)}
                                          onChange={(on) =>
                                            set(
                                              hz(h.id, "analyse"),
                                              on ? [...linked, a] : linked.filter((x) => x !== a),
                                            )
                                          }
                                        >
                                          {fileNameOf(val(d, analysisFile(a)))}
                                          {val(d, analysisDate(a))
                                            ? ` (${formatDate(val(d, analysisDate(a)))})`
                                            : ""}
                                        </Tick>
                                      ))}
                                  </div>
                                ) : (
                                  <p className="text-[13px] text-muted">
                                    {t("Nog geen uitslag voor deze productgroep; voeg die hierboven toe.")}
                                  </p>
                                )}
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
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
  after,
}: {
  step: Step;
  d: FormData;
  set: Change;
  ctx: FormContext;
  readOnly?: boolean;
  missing?: Set<string>;
  /** Extra content below one field (the upload places of a step). */
  after?: { field: string; content: React.ReactNode };
}) {
  const t = textFor(ctx);
  return (
    <div className="flex flex-col gap-6">
      {step.fields.map((f) => {
        if (!visible(f, d)) return null;
        if (f.type === "info")
          return (
            <div key={f.key} className="rounded-[var(--radius-panel)] bg-primary-tint/40 px-4 py-3">
              <p className="text-[14px] font-semibold">{t(f.label)}</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-muted">
                {f.text.map((x, i) => (
                  <li key={i}>{t(x)}</li>
                ))}
              </ul>
            </div>
          );
        const bad = [...missing].some(
          (m) => m === t(f.label) || m.startsWith(`${t(f.label)}:`) || m.startsWith(`${t(f.label)} (`),
        );
        return (
          <div key={f.key} id={`field-${f.key}`}>
            {f.type === "check" ? (
              <div className={cn(bad && "rounded-[var(--radius-control)] bg-bad-tint/30 p-2")}>
                <Input_ f={f} k={f.key} d={d} set={set} ctx={ctx} readOnly={readOnly} />
                {f.help ? <p className="mt-1 pl-7 text-[13px] text-muted">{t(f.help)}</p> : null}
              </div>
            ) : (
              <>
                <Label f={f} ctx={ctx} missing={bad} />
                {f.type === "matrix" ? (
                  <Matrix f={f} d={d} set={set} ctx={ctx} readOnly={readOnly} missing={missing} />
                ) : f.type === "hazards" ? (
                  <Hazards d={d} set={set} ctx={ctx} readOnly={readOnly} missing={missing} />
                ) : (
                  <Input_ f={f} k={f.key} d={d} set={set} ctx={ctx} readOnly={readOnly} />
                )}
                {f.type === "file" && f.info ? (
                  <p className="mt-1 text-[13px] text-muted">{t(f.info)}</p>
                ) : null}
              </>
            )}
            {after?.field === f.key ? after.content : null}
          </div>
        );
      })}
    </div>
  );
}

/** A whole form to read: every step with its answers (QA review, print). */
export function FormAnswers({ steps, d, ctx }: { steps: Step[]; d: FormData; ctx: FormContext }) {
  const t = textFor(ctx);
  return (
    <div className="flex flex-col gap-8">
      {steps.map((s) => (
        <section key={s.key} className="break-inside-avoid-page">
          <h3 className="mb-3 border-b border-line pb-1.5 text-[16px] font-semibold">{t(s.title)}</h3>
          <StepFields step={s} d={d} set={() => {}} ctx={ctx} readOnly />
        </section>
      ))}
    </div>
  );
}
