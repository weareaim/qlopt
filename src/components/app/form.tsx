import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { tr } from "@/lib/i18n";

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
        const common = { id, name: f.name };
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
              <Input
                {...common}
                type="number"
                inputMode="decimal"
                step={f.step ?? "any"}
                value={v === null || v === undefined ? "" : String(v)}
                onChange={(e) => onChange(f.name, e.target.value === "" ? null : Number(e.target.value))}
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
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  fields: FieldDef[];
  initial?: FormValues;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<void> | void;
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

  const submit = async () => {
    const e = validate(fields, values);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } finally {
      setBusy(false);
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormFields
          fields={fields}
          values={values}
          onChange={(n, v) =>
            setValues((p) => {
              const next = { ...p, [n]: v };
              const extra = derive?.(next, n);
              return extra ? { ...next, ...extra } : next;
            })
          }
          errors={errors}
        />
        {typeof children === "function" ? children(values) : children}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
