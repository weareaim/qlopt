import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { LimitParameter, LimitSet } from "@/domain/types";
import { useListOptions, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { EmptyState, Loading } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { ReadOnlyNote, RowList, TabIntro } from "./parts";
import { tr } from "@/lib/i18n";

const fmt = (n: number) => n.toLocaleString("en", { maximumFractionDigits: 3 });

export function describeParameter(p: LimitParameter) {
  if (p.absent) return p.unit ? tr("absent in {unit}", { unit: p.unit }) : tr("absent");
  const u = p.unit ? ` ${p.unit}` : "";
  if (p.min !== null && p.max !== null)
    return `${tr("{from} to {to}", { from: fmt(p.min), to: fmt(p.max) })}${u}`;
  if (p.max !== null) return `${tr("at most {value}", { value: fmt(p.max) })}${u}`;
  if (p.min !== null) return `${tr("at least {value}", { value: fmt(p.min) })}${u}`;
  return tr("no limit");
}

export function SpecificationsTab() {
  const { can } = useReadySession();
  const editable = can("haccp.manage");
  const q = useRows("limit_sets", { order: { column: "name" } });
  const [open, setOpen] = React.useState<LimitSet | "new" | null>(null);
  const sets = q.data ?? [];

  return (
    <div className="max-w-[720px]">
      {!editable ? (
        <ReadOnlyNote>
          {tr("Only people who manage the HACCP register can change specifications.")}
        </ReadOnlyNote>
      ) : null}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <TabIntro>
          {tr("Limit sets that lab results are compared with, one per product or material group.")}
        </TabIntro>
        {editable ? (
          <Button className="shrink-0 self-start" onClick={() => setOpen("new")}>
            <Plus />
            {tr("New limit set")}
          </Button>
        ) : null}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : sets.length ? (
        <RowList>
          {sets.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setOpen(s)}
                className="flex w-full flex-col gap-0.5 px-4 py-3.5 text-left transition-colors hover:bg-background md:px-5"
              >
                <span className="text-[15px] font-medium">{s.name}</span>
                <span className="line-clamp-2 text-[13.5px] text-muted">
                  {[
                    tr(s.sample_type),
                    ...s.parameters.map((p) => `${p.parameter} ${describeParameter(p)}`),
                  ].join(", ")}
                </span>
              </button>
            </li>
          ))}
        </RowList>
      ) : (
        <EmptyState
          title={tr("No limit sets yet")}
          text={tr("Add a limit set so lab results can be checked automatically.")}
        />
      )}
      <LimitSetSheet value={open} editable={editable} onClose={() => setOpen(null)} />
    </div>
  );
}

const emptyParam = (): LimitParameter => ({ parameter: "", unit: "", min: null, max: null, absent: false });

function LimitSetSheet({
  value,
  editable,
  onClose,
}: {
  value: LimitSet | "new" | null;
  editable: boolean;
  onClose: () => void;
}) {
  const { insert, update } = useTable("limit_sets");
  const sampleTypes = useListOptions("sample_type");
  const isNew = value === "new";
  const [name, setName] = React.useState("");
  const [sampleType, setSampleType] = React.useState("");
  const [params, setParams] = React.useState<LimitParameter[]>([]);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!value) return;
    if (value === "new") {
      setName("");
      setSampleType(sampleTypes[0]?.value ?? "");
      setParams([emptyParam()]);
    } else {
      setName(value.name);
      setSampleType(value.sample_type);
      setParams(value.parameters.map((p) => ({ ...p })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const setParam = (i: number, patch: Partial<LimitParameter>) =>
    setParams((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const save = async () => {
    const clean = params
      .filter((p) => p.parameter.trim())
      .map((p) => ({ ...p, parameter: p.parameter.trim(), unit: p.unit.trim() }));
    if (!name.trim()) return void toast.error(tr("Give the limit set a name"));
    if (!clean.length) return void toast.error(tr("Add at least one parameter"));
    const bad = clean.find((p) => !p.absent && p.min !== null && p.max !== null && p.min > p.max);
    if (bad)
      return void toast.error(
        tr("{parameter}: the minimum is above the maximum", { parameter: bad.parameter }),
      );
    setBusy(true);
    try {
      const patch = { name: name.trim(), sample_type: sampleType, parameters: clean };
      if (isNew) await insert.mutateAsync(patch);
      else if (value) await update.mutateAsync({ id: value.id, patch });
      toast.success(isNew ? tr("Limit set added") : tr("Limit set saved"));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const sampleOptions =
    sampleType && !sampleTypes.some((o) => o.value === sampleType)
      ? [...sampleTypes, { value: sampleType, label: sampleType }]
      : sampleTypes;

  return (
    <Sheet
      open={value !== null}
      onOpenChange={(o) => !o && onClose()}
      wide
      title={isNew ? tr("New limit set") : editable ? tr("Edit limit set") : tr("Limit set")}
      footer={
        editable ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              {tr("Cancel")}
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? tr("Saving…") : isNew ? tr("Add limit set") : tr("Save limit set")}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={tr("Name")} htmlFor="ls-name" required>
          <Input id="ls-name" disabled={!editable} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tr("Sample type")} htmlFor="ls-type">
          <NativeSelect
            id="ls-type"
            disabled={!editable}
            value={sampleType}
            onChange={(e) => setSampleType(e.target.value)}
          >
            {sampleOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <h3 className="mb-2 mt-6 text-[14px] font-medium">{tr("Parameters")}</h3>
      <div className="flex flex-col gap-3">
        {params.map((p, i) => (
          <div key={i} className="rounded-[var(--radius-control)] border border-line p-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.6fr_1fr_0.8fr_0.8fr]">
              <Field label={tr("Parameter")} htmlFor={`p-${i}-name`} className="col-span-2 sm:col-span-1">
                <Input
                  id={`p-${i}-name`}
                  disabled={!editable}
                  value={p.parameter}
                  placeholder={tr("e.g. Listeria monocytogenes")}
                  onChange={(e) => setParam(i, { parameter: e.target.value })}
                />
              </Field>
              <Field label={tr("Unit")} htmlFor={`p-${i}-unit`} className="col-span-2 sm:col-span-1">
                <Input
                  id={`p-${i}-unit`}
                  disabled={!editable}
                  value={p.unit}
                  placeholder="cfu/g"
                  onChange={(e) => setParam(i, { unit: e.target.value })}
                />
              </Field>
              <Field label={tr("Minimum")} htmlFor={`p-${i}-min`}>
                <NumberInput
                  id={`p-${i}-min`}
                  disabled={!editable || p.absent}
                  value={p.min}
                  onChange={(min) => setParam(i, { min })}
                />
              </Field>
              <Field label={tr("Maximum")} htmlFor={`p-${i}-max`}>
                <NumberInput
                  id={`p-${i}-max`}
                  disabled={!editable || p.absent}
                  value={p.max}
                  onChange={(max) => setParam(i, { max })}
                />
              </Field>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <label className="flex items-center gap-3 text-[14px]">
                <Switch
                  checked={p.absent}
                  disabled={!editable}
                  onCheckedChange={(absent) =>
                    setParam(i, absent ? { absent, min: null, max: null } : { absent })
                  }
                />
                {tr("Must be absent")}
              </label>
              {editable ? (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => setParams((ps) => ps.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                  {tr("Remove")}
                </Button>
              ) : (
                <span className="num text-[13.5px] text-muted">{describeParameter(p)}</span>
              )}
            </div>
          </div>
        ))}
      </div>
      {editable ? (
        <Button variant="secondary" className="mt-3" onClick={() => setParams((ps) => [...ps, emptyParam()])}>
          <Plus />
          {tr("Add parameter")}
        </Button>
      ) : null}
    </Sheet>
  );
}

function NumberInput({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      step="any"
      disabled={disabled}
      className="num"
      value={value === null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    />
  );
}
