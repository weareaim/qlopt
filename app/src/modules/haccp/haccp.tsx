import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ControlPoint, ControlType, Hold, Measurement } from "@/domain/types";
import { DEFAULT_ROLES } from "@/domain/permissions";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  Page,
  PageHeader,
  Section,
  EmptyState,
  Loading,
  NotFound,
  Panel,
  PageLoading,
} from "@/components/app/page";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { StatusDot, StatusPill } from "@/components/ui/status";
import { formatDateTime, formatShortDate, formatTime, today } from "@/lib/format";
import { localDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { nextInSeries } from "@/app/smart";
import { useSuggestions } from "@/app/data";
import { tr, trn } from "@/lib/i18n";
import { LEVEL } from "./raw-materials";

/** Entry to the hazard analysis of raw materials, with what needs securing. */
function RawMaterialsLink() {
  const groups = (useRows("product_groups").data ?? []).filter((g) => !g.archived_at);
  const hazards = (useRows("hazards").data ?? []).filter(
    (h) => !h.archived_at && groups.some((g) => g.id === h.product_group_id),
  );
  const high = hazards.filter((h) => h.risk_level === "high").length;
  return (
    <Link
      to="/haccp/raw-materials"
      className="group mb-8 flex items-center gap-4 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-4 transition-colors hover:bg-background md:px-5"
    >
      <div className="min-w-0 flex-1">
        <p className="font-heading text-[16px]">{tr("Hazard analysis of raw materials")}</p>
        <p className="mt-0.5 text-[13.5px] text-muted">
          {groups.length
            ? [
                trn(groups.length, "{n} product group", "{n} product groups"),
                trn(
                  hazards.filter((h) => h.relevant).length,
                  "{n} hazard to secure through the supplier",
                  "{n} hazards to secure through the supplier",
                ),
              ].join(" · ")
            : tr("Not filled in yet: read your G&R raw materials or add product groups.")}
        </p>
      </div>
      {high ? <StatusPill tone={LEVEL.high.tone}>{trn(high, "{n} high", "{n} high")}</StatusPill> : null}
      <ChevronRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

const TYPES: { type: ControlType; title: string; text: string }[] = [
  {
    type: "CCP",
    get title() {
      return tr("Critical control points");
    },
    get text() {
      return tr("Steps where control is essential to prevent or remove a hazard.");
    },
  },
  {
    type: "OPRP",
    get title() {
      return tr("Operational prerequisite programmes");
    },
    get text() {
      return tr("Controls that reduce a significant hazard to an acceptable level.");
    },
  },
  {
    type: "PRP",
    get title() {
      return tr("Prerequisite programmes");
    },
    get text() {
      return tr("Basic conditions for hygienic production.");
    },
  },
];

const ROLE_OPTIONS = DEFAULT_ROLES.map((r) => ({
  value: r.key,
  get label() {
    return tr(r.name);
  },
}));
const roleName = (key: string | null) => ROLE_OPTIONS.find((r) => r.value === key)?.label ?? key ?? "-";

const isNumeric = (cp: ControlPoint) => cp.limit_min !== null || cp.limit_max !== null;

export function limitText(cp: ControlPoint): string {
  const u = cp.unit ? ` ${cp.unit}` : "";
  const parts: string[] = [];
  if (cp.limit_min !== null) parts.push(`≥ ${cp.limit_min}${u}`);
  if (cp.limit_max !== null) parts.push(`≤ ${cp.limit_max}${u}`);
  return parts.length ? parts.join(tr(" and ")) : tr("Pass or fail");
}

export function measurementPassed(
  cp: ControlPoint,
  m: Pick<Measurement, "value" | "passed">,
): boolean | null {
  if (!isNumeric(cp)) return m.passed;
  if (m.value === null || m.value === undefined) return null;
  if (cp.limit_min !== null && m.value < cp.limit_min) return false;
  if (cp.limit_max !== null && m.value > cp.limit_max) return false;
  return true;
}

const fmtNum = (v: number | null) =>
  v === null ? "-" : v.toLocaleString("en", { maximumFractionDigits: 2 });

const formatValue = (cp: ControlPoint, m: Measurement) =>
  isNumeric(cp)
    ? `${fmtNum(m.value)}${cp.unit ? ` ${cp.unit}` : ""}`
    : m.passed === null
      ? "-"
      : m.passed
        ? tr("Passed")
        : tr("Failed");

const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export function HaccpPage() {
  const { can } = useReadySession();
  const cps = useRows("control_points", { order: { column: "code" } });
  const ms = useRows("measurements", { order: { column: "measured_at", ascending: false } });
  const [creating, setCreating] = React.useState(false);
  const all = (cps.data ?? []).filter((c) => c.active);
  const measurements = ms.data ?? [];
  const t = today();

  return (
    <Page>
      <PageHeader
        title="HACCP"
        description={tr("The control points of your HACCP plan, with today's monitoring.")}
        actions={
          can("haccp.manage") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Add control point")}
            </Button>
          ) : null
        }
      />
      <RawMaterialsLink />
      {cps.isLoading ? (
        <Loading />
      ) : all.length ? (
        TYPES.map((g) => {
          const rows = all.filter((c) => c.type === g.type);
          if (!rows.length) return null;
          return (
            <Section key={g.type} title={g.title} aside={`${rows.length}`}>
              <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                {rows.map((cp) => {
                  const mine = measurements.filter((m) => m.control_point_id === cp.id);
                  const todayCount = mine.filter((m) => localDate(new Date(m.measured_at)) === t).length;
                  const last = mine[0];
                  const ok = last ? measurementPassed(cp, last) : null;
                  const behind = cp.frequency_per_day !== null && todayCount < cp.frequency_per_day;
                  return (
                    <li key={cp.id}>
                      <Link
                        to="/haccp/$id"
                        params={{ id: cp.id }}
                        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-background md:gap-4 md:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="num shrink-0 text-[13px] text-muted">{cp.code}</span>
                            <span className="truncate text-[15px] font-medium">{cp.name}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[13.5px] text-muted">
                            {[cp.process_step, limitText(cp)].join(", ")}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted md:hidden">
                            <TodayCount count={todayCount} freq={cp.frequency_per_day} behind={behind} />
                            {last ? <LastResult cp={cp} m={last} ok={ok} /> : null}
                          </div>
                        </div>
                        <div className="hidden w-28 shrink-0 text-[13.5px] text-muted md:block">
                          <TodayCount count={todayCount} freq={cp.frequency_per_day} behind={behind} />
                        </div>
                        <div className="hidden w-44 shrink-0 text-[13.5px] md:block">
                          {last ? (
                            <LastResult cp={cp} m={last} ok={ok} />
                          ) : (
                            <span className="text-faint">{tr("No records")}</span>
                          )}
                        </div>
                        <ChevronRight className="hidden size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 sm:block" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          );
        })
      ) : (
        <EmptyState
          title={tr("No control points yet")}
          text={tr("Add the CCPs, OPRPs and PRPs from your HACCP study to start monitoring.")}
        />
      )}
      <ControlPointSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function TodayCount({ count, freq, behind }: { count: number; freq: number | null; behind: boolean }) {
  return (
    <span className={cn("num", behind && "text-warn")}>
      {freq !== null ? tr("{count} of {freq} today", { count, freq }) : tr("{count} today", { count })}
    </span>
  );
}

function LastResult({ cp, m, ok }: { cp: ControlPoint; m: Measurement; ok: boolean | null }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusDot tone={ok === null ? "neutral" : ok ? "good" : "bad"} />
      <span>
        <span className={cn("num", ok === false && "text-bad")}>{formatValue(cp, m)}</span>
        <span className="text-muted">
          , {formatShortDate(localDate(new Date(m.measured_at)))} {formatTime(m.measured_at)}
        </span>
      </span>
    </span>
  );
}

function cpFields(isNew: boolean, steps: string[], units: string[]): FieldDef[] {
  return [
    // New points get their code automatically (CCP 4, OPRP 2, ...); existing codes may be corrected.
    ...(isNew ? [] : [{ name: "code", label: tr("Code"), type: "text", required: true } as FieldDef]),
    {
      name: "type",
      label: tr("Type"),
      type: "select",
      required: true,
      options: [
        { value: "CCP", label: "CCP" },
        { value: "OPRP", label: "OPRP" },
        { value: "PRP", label: "PRP" },
      ],
    },
    { name: "name", label: tr("Name"), type: "text", required: true, wide: true },
    { name: "process_step", label: tr("Process step"), type: "text", required: true, suggestions: steps },
    { name: "responsible_role", label: tr("Responsible role"), type: "select", options: ROLE_OPTIONS },
    { name: "hazard", label: tr("Hazard"), type: "textarea", required: true },
    {
      name: "limit_min",
      label: tr("Lower limit"),
      type: "number",
      hint: tr("Leave both limits empty for a pass or fail check."),
    },
    { name: "limit_max", label: tr("Upper limit"), type: "number" },
    { name: "unit", label: tr("Unit"), type: "text", placeholder: `${tr("e.g.")} °C`, suggestions: units },
    { name: "frequency_per_day", label: tr("Checks per day"), type: "number", step: "1" },
    {
      name: "monitoring",
      label: tr("Monitoring"),
      type: "textarea",
      required: true,
      placeholder: tr("What is checked, how and when"),
    },
    { name: "corrective_action", label: tr("Corrective action"), type: "textarea", required: true },
    {
      name: "active",
      label: tr("Active"),
      type: "switch",
      hint: tr("Inactive points are hidden from the register."),
    },
  ];
}

function ControlPointSheet({
  open,
  onOpenChange,
  cp,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cp?: ControlPoint;
}) {
  const { insert, update } = useTable("control_points");
  const navigate = useNavigate();
  const all = useRows("control_points").data ?? [];
  const steps = useSuggestions(["control_points", "process_step"]);
  const units = useSuggestions(["control_points", "unit"]);
  const codeFor = (type: unknown) =>
    nextInSeries(
      String(type || "CCP"),
      " ",
      all.map((x) => x.code),
    );
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={cp ? tr("Edit control point") : tr("Add control point")}
      fields={cpFields(!cp, steps, units)}
      description={cp ? undefined : tr("The code follows from the type and is assigned automatically.")}
      children={(v) =>
        cp ? null : (
          <p className="mt-4 text-[13.5px] text-muted">
            {tr("This point gets the code {code}.", { code: codeFor(v.type) })}
          </p>
        )
      }
      initial={cp ? { ...cp } : { type: "CCP", active: true, responsible_role: "production" }}
      submitLabel={cp ? tr("Save changes") : tr("Add control point")}
      onSubmit={async (v) => {
        const patch: Partial<ControlPoint> = {
          code: cp ? String(v.code ?? "") : codeFor(v.type),
          name: String(v.name ?? ""),
          type: v.type as ControlType,
          process_step: String(v.process_step ?? ""),
          hazard: String(v.hazard ?? ""),
          limit_min: (v.limit_min as number | null) ?? null,
          limit_max: (v.limit_max as number | null) ?? null,
          unit: (v.unit as string | null) || null,
          monitoring: String(v.monitoring ?? ""),
          frequency_per_day: (v.frequency_per_day as number | null) ?? null,
          corrective_action: String(v.corrective_action ?? ""),
          responsible_role: (v.responsible_role as string | null) || null,
          active: Boolean(v.active),
        };
        if (cp) {
          await update.mutateAsync({ id: cp.id, patch });
          toast.success(tr("Control point saved"));
        } else {
          const row = await insert.mutateAsync(patch);
          toast.success(tr("{code} added", { code: row.code }));
          void navigate({ to: "/haccp/$id", params: { id: row.id } });
        }
      }}
    />
  );
}

export function ControlPointPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const q = useRow("control_points", id);
  const ms = useRows("measurements", {
    eq: { control_point_id: id },
    order: { column: "measured_at", ascending: false },
  });
  const [editing, setEditing] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const cp = q.data;

  if (q.isLoading) return <PageLoading />;
  if (!cp) return <NotFound what={tr("Control point")} back={{ to: "/haccp", label: "HACCP" }} />;

  const since = Date.now() - 7 * 86_400_000;
  const recent = (ms.data ?? []).filter((m) => Date.parse(m.measured_at) >= since);
  const numeric = isNumeric(cp);

  return (
    <Page>
      <PageHeader
        back={{ to: "/haccp", label: "HACCP" }}
        eyebrow={
          <span className="num">
            {cp.code}, {cp.process_step}
          </span>
        }
        title={cp.name}
        actions={
          <>
            {can("haccp.manage") ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                {tr("Edit")}
              </Button>
            ) : null}
            {can("records.edit") ? (
              <Button onClick={() => setRecording(true)}>
                <Plus />
                {tr("Record measurement")}
              </Button>
            ) : null}
          </>
        }
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: tr("Critical limit"), value: <span className="num">{limitText(cp)}</span> },
                  { label: tr("Type"), value: cp.type },
                  { label: tr("Hazard"), value: cp.hazard, wide: true },
                  { label: tr("Monitoring"), value: cp.monitoring, wide: true },
                  {
                    label: tr("Frequency"),
                    value:
                      cp.frequency_per_day !== null
                        ? trn(cp.frequency_per_day, "{n} check per day", "{n} checks per day")
                        : tr("As described in monitoring"),
                  },
                  { label: tr("Responsible"), value: roleName(cp.responsible_role) },
                  { label: tr("Corrective action"), value: cp.corrective_action, wide: true },
                ]}
              />
            </Section>
            {numeric && recent.length > 1 ? (
              <Section title={tr("Last 7 days")}>
                <Panel className="px-4 py-4 md:px-5">
                  <MeasurementChart cp={cp} rows={[...recent].reverse()} />
                </Panel>
              </Section>
            ) : null}
            <Section
              title={tr("Recent measurements")}
              aside={tr("{n} in the last 7 days", { n: recent.length })}
            >
              {recent.length ? (
                <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                  {recent.map((m) => {
                    const ok = measurementPassed(cp, m);
                    return (
                      <li key={m.id} className="flex items-center gap-3 px-4 py-3 md:px-5">
                        <StatusDot tone={ok === null ? "neutral" : ok ? "good" : "bad"} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14.5px]">
                            {[m.batch, m.product].filter(Boolean).join(", ")}
                          </div>
                          <div className="truncate text-[13px] text-muted">
                            {formatDateTime(m.measured_at)}, {m.measured_by}
                            {m.note ? `, ${m.note}` : ""}
                          </div>
                        </div>
                        <span className={cn("num shrink-0 text-[15px]", ok === false && "text-bad")}>
                          {formatValue(cp, m)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState title={tr("No measurements in the last 7 days")} />
              )}
            </Section>
          </>
        }
        side={
          <SideBlock title={tr("History")}>
            <AuditTrail table="control_points" id={cp.id} />
          </SideBlock>
        }
      />
      <ControlPointSheet open={editing} onOpenChange={setEditing} cp={cp} />
      <RecordSheet open={recording} onOpenChange={setRecording} cp={cp} />
    </Page>
  );
}

function RecordSheet({
  open,
  onOpenChange,
  cp,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cp: ControlPoint;
}) {
  const { me } = useReadySession();
  const { insert } = useTable("measurements");
  const holds = useTable("holds");
  const navigate = useNavigate();
  const numeric = isNumeric(cp);
  const blank = () => ({
    batch: "",
    product: "",
    value: "",
    passed: true,
    measured_by: me.full_name,
    measured_at: nowLocal(),
    note: "",
  });
  const [v, setV] = React.useState(blank);
  const [saved, setSaved] = React.useState<Measurement | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setV(blank());
      setSaved(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const valueNum = v.value.trim() === "" ? null : Number(v.value.replace(",", "."));
  const ok = measurementPassed(cp, { value: Number.isFinite(valueNum) ? valueNum : null, passed: v.passed });
  const valid =
    v.batch.trim() &&
    v.measured_by.trim() &&
    v.measured_at &&
    (!numeric || (valueNum !== null && Number.isFinite(valueNum)));

  const save = async () => {
    setBusy(true);
    try {
      const row = await insert.mutateAsync({
        control_point_id: cp.id,
        batch: v.batch.trim(),
        product: v.product.trim() || null,
        value: numeric ? valueNum : null,
        passed: numeric ? ok : v.passed,
        measured_by: v.measured_by.trim(),
        measured_at: new Date(v.measured_at).toISOString(),
        note: v.note.trim() || null,
      });
      if (ok === false) {
        setSaved(row);
        toast.error(tr("Outside the critical limit, take corrective action"));
      } else {
        toast.success(tr("Measurement recorded"));
        onOpenChange(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const placeOnHold = async () => {
    if (!saved) return;
    const row = await holds.insert.mutateAsync({
      item: saved.product || cp.name,
      item_kind: "finished",
      batch: saved.batch,
      quantity: null,
      unit: null,
      location: null,
      reason: tr("{code} {name} outside the critical limit ({value}, limit {limit})", {
        code: cp.code,
        name: cp.name,
        value: formatValue(cp, saved),
        limit: limitText(cp),
      }),
      source_type: "control_points",
      source_id: cp.id,
      source_label: cp.code,
      status: "on_hold",
      created_by_agent: false,
    } as Partial<Hold>);
    toast.success(tr("{number} placed on hold", { number: row.number }));
    onOpenChange(false);
    void navigate({ to: "/holds/$id", params: { id: row.id } });
  };

  const set =
    (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setV((p) => ({ ...p, [k]: e.target.value }));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={saved ? tr("Outside the critical limit") : tr("Record measurement")}
      description={tr("{code}, {name}, limit {limit}", {
        code: cp.code,
        name: cp.name,
        limit: limitText(cp),
      })}
      footer={
        saved ? (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tr("Close")}
            </Button>
            <Button variant="danger" onClick={placeOnHold}>
              {tr("Place batch on hold")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tr("Cancel")}
            </Button>
            <Button onClick={save} disabled={!valid || busy}>
              {busy ? tr("Saving…") : tr("Record measurement")}
            </Button>
          </>
        )
      }
    >
      {saved ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-[var(--radius-panel)] border border-bad/30 bg-bad-tint px-4 py-3 text-[14.5px]">
            <div className="font-medium text-bad">
              {tr("{value} for batch {batch}", { value: formatValue(cp, saved), batch: saved.batch })}
            </div>
            <div className="mt-1 text-foreground">
              {tr("The measurement is saved. Take the corrective action now.")}
            </div>
          </div>
          <Field label={tr("Corrective action")}>
            <p className="whitespace-pre-line text-[15px]">{cp.corrective_action}</p>
          </Field>
        </div>
      ) : (
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) void save();
          }}
        >
          <Field label={tr("Batch")} required htmlFor="m-batch">
            <Input
              id="m-batch"
              value={v.batch}
              onChange={set("batch")}
              placeholder={`${tr("e.g.")} B-1104-01`}
            />
          </Field>
          <Field label={tr("Product")} htmlFor="m-product">
            <Input id="m-product" value={v.product} onChange={set("product")} />
          </Field>
          {numeric ? (
            <Field
              label={cp.unit ? tr("Value ({unit})", { unit: cp.unit }) : tr("Value")}
              required
              htmlFor="m-value"
              className="sm:col-span-2"
            >
              <Input
                id="m-value"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={v.value}
                onChange={set("value")}
                className="num"
              />
            </Field>
          ) : (
            <div className="flex items-center justify-between gap-4 sm:col-span-2">
              <label htmlFor="m-passed" className="text-[14px]">
                <span className="font-medium">{tr("Check passed")}</span>
                <span className="block text-[13px] text-muted">
                  {tr("Switch off when the check failed.")}
                </span>
              </label>
              <Switch
                id="m-passed"
                checked={v.passed}
                onCheckedChange={(c) => setV((p) => ({ ...p, passed: c }))}
              />
            </div>
          )}
          {ok !== null && (!numeric || v.value.trim()) ? (
            <div className="flex items-center gap-2 text-[14px] sm:col-span-2">
              <StatusPill tone={ok ? "good" : "bad"}>
                {ok ? tr("Within limit") : tr("Outside limit")}
              </StatusPill>
              {!ok ? (
                <span className="text-muted">{tr("You will be asked to take corrective action.")}</span>
              ) : null}
            </div>
          ) : null}
          <Field label={tr("Measured by")} required htmlFor="m-by">
            <Input id="m-by" value={v.measured_by} onChange={set("measured_by")} />
          </Field>
          <Field label={tr("Measured at")} required htmlFor="m-at">
            <Input id="m-at" type="datetime-local" value={v.measured_at} onChange={set("measured_at")} />
          </Field>
          <Field label={tr("Note")} htmlFor="m-note" className="sm:col-span-2">
            <Textarea id="m-note" value={v.note} onChange={set("note")} className="min-h-20" />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      )}
    </Sheet>
  );
}

/** Values over time with the critical limit as a dashed line. Plain SVG, scales to the panel width. */
function MeasurementChart({ cp, rows }: { cp: ControlPoint; rows: Measurement[] }) {
  const W = 600;
  const H = 150;
  const padX = 6;
  const padY = 12;
  const pts = rows.filter((m) => m.value !== null);
  const limits = [cp.limit_min, cp.limit_max].filter((x): x is number => x !== null);
  const vals = [...pts.map((m) => m.value as number), ...limits];
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const margin = (hi - lo || 1) * 0.15;
  lo -= margin;
  hi += margin;
  const t0 = Date.parse(pts[0].measured_at);
  const t1 = Date.parse(pts[pts.length - 1].measured_at);
  const x = (m: Measurement) => padX + ((Date.parse(m.measured_at) - t0) / (t1 - t0 || 1)) * (W - padX * 2);
  const y = (v: number) => H - padY - ((v - lo) / (hi - lo)) * (H - padY * 2);
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label={tr("Measurements compared with the limit {limit}", { limit: limitText(cp) })}
      >
        {limits.map((l) => (
          <line
            key={l}
            x1={0}
            x2={W}
            y1={y(l)}
            y2={y(l)}
            stroke="var(--color-bad)"
            strokeOpacity={0.5}
            strokeDasharray="5 4"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <polyline
          points={pts.map((m) => `${x(m)},${y(m.value as number)}`).join(" ")}
          fill="none"
          stroke="var(--color-primary)"
          strokeOpacity={0.6}
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {pts.map((m) => {
          const ok = measurementPassed(cp, m);
          return (
            <circle
              key={m.id}
              cx={x(m)}
              cy={y(m.value as number)}
              r={ok ? 3 : 4.5}
              fill={ok ? "var(--color-primary)" : "var(--color-bad)"}
            />
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="num">
          {tr("{from} to {to}", {
            from: formatShortDate(pts[0].measured_at.slice(0, 10)),
            to: formatShortDate(pts[pts.length - 1].measured_at.slice(0, 10)),
          })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 border-t border-dashed border-bad" aria-hidden />
          {tr("Limit")} {limitText(cp)}
        </span>
      </div>
    </div>
  );
}
