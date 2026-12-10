import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { getLocale, tr } from "@/lib/i18n";
import {
  AiUploadBar,
  linkExtraction,
  type DocumentUpload,
  type Extraction,
} from "@/components/app/ai-upload";

export type FieldDef =
  | {
      name: string;
      label: string;
      type: "text" | "date" | "email";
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
      {fields.map((f) => {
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
                  autoComplete={list ? "off" : undefined}
                  value={String(v ?? "")}
                  placeholder={"placeholder" in f ? f.placeholder : undefined}
                  onChange={(e) => onChange(f.name, e.target.value || null)}
                />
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
    if ("required" in f && f.required) {
      const v = values[f.name];
      if (v === null || v === undefined || (typeof v === "string" && !v.trim()))
        errors[f.name] = tr("{field} is required", { field: f.label });
    }
  }
  return errors;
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
      const row = await onSubmit(v);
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
