import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { CountrySelect } from "@/components/ui/country-select";
import { emailSuggestion, isEmail, normalizeEmail } from "@/domain/email";
import { normalizeCountry } from "@/domain/countries";
import { toast } from "sonner";
import { getLocale, tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  AiUploadBar,
  linkExtraction,
  type DocumentUpload,
  type Extraction,
} from "@/components/app/ai-upload";

export type FieldDef = FieldDefBase & {
  /** Only shown (and only checked) when this holds, e.g. a name field only for a new machine. */
  showIf?: (values: FormValues) => boolean;
};

type FieldDefBase =
  | {
      name: string;
      label: string;
      type: "text" | "date" | "email" | "tel" | "url";
      required?: boolean;
      hint?: string;
      placeholder?: string;
      wide?: boolean;
      /** Earlier values offered while typing; anything new may still be typed. */
      suggestions?: string[];
    }
  | {
      name: string;
      label: string;
      type: "number";
      required?: boolean;
      hint?: string;
      step?: string;
      wide?: boolean;
    }
  | {
      name: string;
      label: string;
      type: "textarea";
      required?: boolean;
      hint?: string;
      placeholder?: string;
      wide?: boolean;
    }
  | {
      name: string;
      label: string;
      type: "select";
      options: { value: string; label: string }[];
      required?: boolean;
      hint?: string;
      wide?: boolean;
    }
  | {
      name: string;
      label: string;
      /** Several options at once; the value is an array of option values. */
      type: "multiselect";
      options: { value: string; label: string }[];
      required?: boolean;
      hint?: string;
      wide?: boolean;
    }
  | { name: string; label: string; type: "country"; required?: boolean; hint?: string; wide?: boolean }
  | { name: string; label: string; type: "switch"; hint?: string; wide?: boolean };

export type FormValues = Record<string, unknown>;

/** Generic form. Field definitions are data, so organisations can later adjust forms without code. */
export function FormFields({
  fields,
  values,
  onChange,
  errors,
}: {
  fields: FieldDef[];
  values: FormValues;
  onChange: (name: string, value: unknown) => void;
  errors?: Record<string, string>;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields
        .filter((f) => !f.showIf || f.showIf(values))
        .map((f) => {
          const id = `f-${f.name}`;
          const v = values[f.name];
          const wide = f.wide || f.type === "textarea" || f.type === "switch";
          const invalid = errors?.[f.name] ? true : undefined;
          const common = { id, name: f.name, "aria-invalid": invalid };
          let control: React.ReactNode;
          switch (f.type) {
            case "textarea":
              control = (
                <Textarea
                  {...common}
                  value={String(v ?? "")}
                  placeholder={f.placeholder}
                  onChange={(e) => onChange(f.name, e.target.value)}
                />
              );
              break;
            case "select":
              control = (
                <NativeSelect
                  {...common}
                  value={String(v ?? "")}
                  onChange={(e) => onChange(f.name, e.target.value || null)}
                >
                  <option value="">{tr("Choose…")}</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </NativeSelect>
              );
              break;
            case "switch":
              return (
                <div key={f.name} className="flex items-center justify-between gap-4 sm:col-span-2">
                  <label htmlFor={id} className="text-[14px]">
                    <span className="font-medium">{f.label}</span>
                    {f.hint ? <span className="block text-[13px] text-muted">{f.hint}</span> : null}
                  </label>
                  <Switch id={id} checked={Boolean(v)} onCheckedChange={(c) => onChange(f.name, c)} />
                </div>
              );
            case "multiselect": {
              const chosen = Array.isArray(v) ? (v as string[]) : [];
              return (
                <fieldset
                  key={f.name}
                  id={id}
                  tabIndex={-1}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? `${id}-error` : undefined}
                  className="flex min-w-0 flex-col gap-1.5 outline-none sm:col-span-2"
                >
                  <legend className="mb-1.5 text-[13.5px] font-semibold text-foreground">
                    {f.label}
                    {f.required ? (
                      <span className="ml-0.5 text-bad" aria-hidden>
                        *
                      </span>
                    ) : null}
                  </legend>
                  <div
                    className={cn(
                      "grid grid-cols-1 gap-x-4 gap-y-2 rounded-[var(--radius-control)] border border-line-strong bg-surface p-3 sm:grid-cols-2",
                      invalid && "border-bad",
                    )}
                  >
                    {f.options.map((o) => (
                      <label key={o.value} className="flex items-start gap-2 text-[14px]">
                        <input
                          type="checkbox"
                          className="mt-1 shrink-0"
                          checked={chosen.includes(o.value)}
                          onChange={(e) =>
                            onChange(
                              f.name,
                              // In the order of the options, whatever the order of ticking.
                              e.target.checked
                                ? f.options
                                    .map((x) => x.value)
                                    .filter((x) => x === o.value || chosen.includes(x))
                                : chosen.filter((x) => x !== o.value),
                            )
                          }
                        />
                        {o.label}
                      </label>
                    ))}
                  </div>
                  {invalid ? (
                    <p id={`${id}-error`} role="alert" className="text-[13px] text-bad">
                      {errors?.[f.name]}
                    </p>
                  ) : f.hint ? (
                    <p className="text-[13px] text-muted">{f.hint}</p>
                  ) : null}
                </fieldset>
              );
            }
            case "country":
              control = (
                <CountrySelect {...common} value={v as string | null} onValue={(c) => onChange(f.name, c)} />
              );
              break;
            case "number":
              control = (
                <DecimalInput
                  {...common}
                  value={typeof v === "number" ? v : null}
                  onValue={(n) => onChange(f.name, n)}
                />
              );
              break;
            default: {
              const list = "suggestions" in f && f.suggestions?.length ? `${id}-list` : undefined;
              control = (
                <>
                  <Input
                    {...common}
                    type={f.type}
                    list={list}
                    autoComplete={
                      list ? "off" : f.type === "email" ? "email" : f.type === "tel" ? "tel" : undefined
                    }
                    inputMode={f.type === "email" ? "email" : f.type === "tel" ? "tel" : undefined}
                    spellCheck={f.type === "email" || f.type === "url" ? false : undefined}
                    autoCapitalize={f.type === "email" || f.type === "url" ? "none" : undefined}
                    value={String(v ?? "")}
                    placeholder={"placeholder" in f ? f.placeholder : undefined}
                    onChange={(e) => onChange(f.name, e.target.value || null)}
                    onBlur={
                      f.type === "email" && typeof v === "string" && v !== normalizeEmail(v)
                        ? () => onChange(f.name, normalizeEmail(v) || null)
                        : undefined
                    }
                  />
                  {f.type === "email" ? (
                    <EmailSuggestion value={String(v ?? "")} onAccept={(s) => onChange(f.name, s)} />
                  ) : null}
                  {list ? (
                    <datalist id={list}>
                      {(f as { suggestions: string[] }).suggestions.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  ) : null}
                </>
              );
            }
          }
          return (
            <Field
              key={f.name}
              label={f.label}
              hint={f.hint}
              required={"required" in f ? f.required : false}
              error={errors?.[f.name]}
              htmlFor={id}
              className={wide ? "sm:col-span-2" : undefined}
            >
              {control}
            </Field>
          );
        })}
    </div>
  );
}

/** "Did you mean …@gmail.com?" under an email field with a likely typo in the domain. One click fixes it. */
export function EmailSuggestion({ value, onAccept }: { value: string; onAccept: (s: string) => void }) {
  const suggestion = emailSuggestion(value);
  if (!suggestion) return null;
  return (
    <p className="text-[13px] text-muted">
      {tr("Did you mean")}{" "}
      <button
        type="button"
        className="font-medium text-primary underline-offset-4 hover:underline"
        onClick={() => onAccept(suggestion)}
      >
        {suggestion}
      </button>
      ?
    </p>
  );
}

/** Parses "4,5", "4.5" and " -1,25 " alike. Returns NaN for anything that is not a number. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(/\s/g, "").replace(",", ".");
  return t === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number.NaN : Number(t);
}

/**
 * Number field that accepts a decimal comma as well as a point (4,5 °C).
 * Keeps what you typed while you type; reports a number, or null when empty.
 */
export function DecimalInput({
  value,
  onValue,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | null;
  onValue: (n: number | null) => void;
}) {
  const show = (n: number | null) =>
    n === null ? "" : getDecimalSeparator() === "," ? String(n).replace(".", ",") : String(n);
  const [text, setText] = React.useState(show(value));
  React.useEffect(() => {
    // Only overwrite the text when the value changed from outside this field.
    const parsed = parseDecimal(text);
    if (value === null ? text.trim() !== "" && !Number.isNaN(parsed) : parsed !== value) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const bad = text.trim() !== "" && Number.isNaN(parseDecimal(text));
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      aria-invalid={bad || props["aria-invalid"] ? true : undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseDecimal(e.target.value);
        onValue(e.target.value.trim() === "" ? null : Number.isNaN(n) ? null : n);
      }}
    />
  );
}

function getDecimalSeparator() {
  return getLocale() === "nl" ? "," : ".";
}

/** Moves focus to the first field with an error, so keyboard and screen reader users land on it. */
export function focusFirstError(errors: Record<string, string>) {
  const first = Object.keys(errors)[0];
  if (!first) return;
  requestAnimationFrame(() => document.getElementById(`f-${first}`)?.focus());
}

export function validate(fields: FieldDef[], values: FormValues) {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (f.showIf && !f.showIf(values)) continue;
    const v = values[f.name];
    const empty =
      v === null ||
      v === undefined ||
      (typeof v === "string" && !v.trim()) ||
      (Array.isArray(v) && !v.length);
    if ("required" in f && f.required && empty) {
      errors[f.name] =
        f.type === "multiselect" ? tr("Choose at least one") : tr("{field} is required", { field: f.label });
      continue;
    }
    if (empty) continue;
    if (f.type === "email" && !isEmail(String(v)))
      errors[f.name] = tr("Enter an email address like name@company.com");
    if (f.type === "url" && !/^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(String(v).trim()))
      errors[f.name] = tr("Enter a web address like www.company.com");
  }
  return errors;
}

/** Values as we store them: email addresses trimmed and in lower case, countries by their Dutch name. */
export function cleanValues(fields: FieldDef[], values: FormValues): FormValues {
  const out = { ...values };
  for (const f of fields) {
    const v = out[f.name];
    if (typeof v !== "string") continue;
    if (f.type === "email") out[f.name] = normalizeEmail(v) || null;
    else if (f.type === "country") out[f.name] = normalizeCountry(v);
    else if (f.type !== "textarea") out[f.name] = v.trim() || null;
  }
  return out;
}

/** A sheet with a generic form and a save button that names the action. */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  fields,
  initial,
  submitLabel,
  onSubmit,
  derive,
  children,
  upload,
  centered,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  fields: FieldDef[];
  initial?: FormValues;
  submitLabel: string;
  /** Saves. Return the saved row to link an uploaded document to it. */
  onSubmit: (values: FormValues) => Promise<unknown> | unknown;
  /** Shows "Upload document" at the top: the AI reads the fields from a photo, scan or PDF. */
  upload?: DocumentUpload;
  /** Fills in related fields after a change, e.g. the product that belongs to a batch. Return only what to set. */
  derive?: (values: FormValues, changed: string) => FormValues | null | undefined;
  /** Extra content under the fields, such as a preview of the code a record will get. */
  children?: React.ReactNode | ((values: FormValues) => React.ReactNode);
  /** Opens as a window in the middle of the screen, so the whole form is in view. */
  centered?: boolean;
}) {
  const [values, setValues] = React.useState<FormValues>(initial ?? {});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues(initial ?? {});
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const extraction = React.useRef<Extraction | null>(null);
  React.useEffect(() => {
    if (open) extraction.current = null;
  }, [open]);

  /** Saves with these values; throws when that fails. Used by the save button and the document upload. */
  const save = async (v: FormValues) => {
    const e = validate(fields, v);
    if (Object.keys(e).length) {
      setErrors(e);
      focusFirstError(e);
      throw new Error(tr("Fill in the required fields."));
    }
    setBusy(true);
    try {
      const row = await onSubmit(cleanValues(fields, v));
      if (upload) await linkExtraction(extraction.current, upload.table, row);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const e = validate(fields, values);
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return;
    }
    try {
      await save(values);
    } catch (err) {
      toast.error(
        tr("Could not save. {reason}", { reason: err instanceof Error ? err.message : String(err) }),
      );
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      centered={centered}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? tr("Saving…") : submitLabel}
          </Button>
        </>
      }
    >
      {upload ? (
        <AiUploadBar
          upload={upload}
          fields={fields}
          values={values}
          onApply={(v) => {
            setErrors({});
            setValues(v);
          }}
          saveWith={save}
          onExtraction={(x) => (extraction.current = x)}
          complete={(merged, read) => {
            if (!derive) return merged;
            let next = merged;
            for (const name of read) {
              const extra = derive(next, name);
              if (!extra) continue;
              for (const [k, v] of Object.entries(extra)) if (!read.includes(k)) next = { ...next, [k]: v };
            }
            return next;
          }}
        />
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormFields
          fields={fields}
          values={values}
          onChange={(n, v) => {
            if (errors[n])
              setErrors((prev) => {
                const rest = { ...prev };
                delete rest[n];
                return rest;
              });
            setValues((p) => {
              const next = { ...p, [n]: v };
              const extra = derive?.(next, n);
              return extra ? { ...next, ...extra } : next;
            });
          }}
          errors={errors}
        />
        {typeof children === "function" ? children(values) : children}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
