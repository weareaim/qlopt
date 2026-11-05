import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ControlPoint, ControlType, Hold, Measurement } from "@/domain/types";
import { DEFAULT_ROLES } from "@/domain/permissions";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, Panel } from "@/components/app/page";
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

const TYPES: { type: ControlType; title: string; text: string }[] = [
  {
    type: "CCP",
    title: "Critical control points",
    text: "Steps where control is essential to prevent or remove a hazard.",
  },
  {
    type: "OPRP",
    title: "Operational prerequisite programmes",
    text: "Controls that reduce a significant hazard to an acceptable level.",
  },
  { type: "PRP", title: "Prerequisite programmes", text: "Basic conditions for hygienic production." },
];

const ROLE_OPTIONS = DEFAULT_ROLES.map((r) => ({ value: r.key, label: r.name }));
const roleName = (key: string | null) => ROLE_OPTIONS.find((r) => r.value === key)?.label ?? key ?? "-";

const isNumeric = (cp: ControlPoint) => cp.limit_min !== null || cp.limit_max !== null;

export function limitText(cp: ControlPoint): string {
  const u = cp.unit ? ` ${cp.unit}` : "";
  const parts: string[] = [];
  if (cp.limit_min !== null) parts.push(`≥ ${cp.limit_min}${u}`);
  if (cp.limit_max !== null) parts.push(`≤ ${cp.limit_max}${u}`);
  return parts.length ? parts.join(" and ") : "Pass or fail";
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
        ? "Passed"
        : "Failed";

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
        description="The control points of your HACCP plan, with today's monitoring."
        actions={
          can("haccp.manage") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Add control point
            </Button>
          ) : null
        }
      />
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
                            <span className="text-faint">No records</span>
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
          title="No control points yet"
          text="Add the CCPs, OPRPs and PRPs from your HACCP study to start monitoring."
        />
      )}
      <ControlPointSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function TodayCount({ count, freq, behind }: { count: number; freq: number | null; behind: boolean }) {
  return (
    <span className={cn("num", behind && "text-warn")}>
      {freq !== null ? `${count} of ${freq} today` : `${count} today`}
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

function cpFields(): FieldDef[] {
  return [
    { name: "code", label: "Code", type: "text", required: true, placeholder: "e.g. CCP 4" },
    {
      name: "type",
      label: "Type",
      type: "select",
      required: true,
      options: [
        { value: "CCP", label: "CCP" },
        { value: "OPRP", label: "OPRP" },
        { value: "PRP", label: "PRP" },
      ],
    },
    { name: "name", label: "Name", type: "text", required: true, wide: true },
    { name: "process_step", label: "Process step", type: "text", required: true },
    { name: "responsible_role", label: "Responsible role", type: "select", options: ROLE_OPTIONS },
    { name: "hazard", label: "Hazard", type: "textarea", required: true },
    {
      name: "limit_min",
      label: "Lower limit",
      type: "number",
      hint: "Leave both limits empty for a pass or fail check.",
    },
    { name: "limit_max", label: "Upper limit", type: "number" },
    { name: "unit", label: "Unit", type: "text", placeholder: "e.g. °C" },
    { name: "frequency_per_day", label: "Checks per day", type: "number", step: "1" },
    {
      name: "monitoring",
      label: "Monitoring",
      type: "textarea",
      required: true,
      placeholder: "What is checked, how and when",
    },
    { name: "corrective_action", label: "Corrective action", type: "textarea", required: true },
    {
      name: "active",
      label: "Active",
      type: "switch",
      hint: "Inactive points are hidden from the register.",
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
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={cp ? "Edit control point" : "Add control point"}
      fields={cpFields()}
      initial={cp ? { ...cp } : { type: "CCP", active: true, responsible_role: "production" }}
      submitLabel={cp ? "Save changes" : "Add control point"}
      onSubmit={async (v) => {
        const patch: Partial<ControlPoint> = {
          code: String(v.code ?? ""),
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
          toast.success("Control point saved");
        } else {
          const row = await insert.mutateAsync(patch);
          toast.success(`${row.code} added`);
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

  if (q.isLoading) return <Loading />;
  if (!cp) return <NotFound what="Control point" back={{ to: "/haccp", label: "HACCP" }} />;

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
                Edit
              </Button>
            ) : null}
            {can("records.edit") ? (
              <Button onClick={() => setRecording(true)}>
                <Plus />
                Record measurement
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
                  { label: "Critical limit", value: <span className="num">{limitText(cp)}</span> },
                  { label: "Type", value: cp.type },
                  { label: "Hazard", value: cp.hazard, wide: true },
                  { label: "Monitoring", value: cp.monitoring, wide: true },
                  {
                    label: "Frequency",
                    value:
                      cp.frequency_per_day !== null
                        ? `${cp.frequency_per_day} checks per day`
                        : "As described in monitoring",
                  },
                  { label: "Responsible", value: roleName(cp.responsible_role) },
                  { label: "Corrective action", value: cp.corrective_action, wide: true },
                ]}
              />
            </Section>
            {numeric && recent.length > 1 ? (
              <Section title="Last 7 days">
                <Panel className="px-4 py-4 md:px-5">
                  <MeasurementChart cp={cp} rows={[...recent].reverse()} />
                </Panel>
              </Section>
            ) : null}
            <Section title="Recent measurements" aside={`${recent.length} in the last 7 days`}>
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
                <EmptyState title="No measurements in the last 7 days" />
              )}
            </Section>
          </>
        }
        side={
          <SideBlock title="History">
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
        toast.error("Outside the critical limit, take corrective action");
      } else {
        toast.success("Measurement recorded");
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
      reason: `${cp.code} ${cp.name} outside the critical limit (${formatValue(cp, saved)}, limit ${limitText(cp)})`,
      source_type: "control_points",
      source_id: cp.id,
      source_label: cp.code,
      status: "on_hold",
      created_by_agent: false,
    } as Partial<Hold>);
    toast.success(`${row.number} placed on hold`);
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
      title={saved ? "Outside the critical limit" : "Record measurement"}
      description={`${cp.code}, ${cp.name}, limit ${limitText(cp)}`}
      footer={
        saved ? (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button variant="danger" onClick={placeOnHold}>
              Place batch on hold
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!valid || busy}>
              {busy ? "Saving…" : "Record measurement"}
            </Button>
          </>
        )
      }
    >
      {saved ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-[var(--radius-panel)] border border-bad/30 bg-bad-tint px-4 py-3 text-[14.5px]">
            <div className="font-medium text-bad">
              {formatValue(cp, saved)} for batch {saved.batch}
            </div>
            <div className="mt-1 text-foreground">
              The measurement is saved. Take the corrective action now.
            </div>
          </div>
          <Field label="Corrective action">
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
          <Field label="Batch" required htmlFor="m-batch">
            <Input id="m-batch" value={v.batch} onChange={set("batch")} placeholder="e.g. B-1104-01" />
          </Field>
          <Field label="Product" htmlFor="m-product">
            <Input id="m-product" value={v.product} onChange={set("product")} />
          </Field>
          {numeric ? (
            <Field
              label={`Value${cp.unit ? ` (${cp.unit})` : ""}`}
              required
              htmlFor="m-value"
              className="sm:col-span-2"
            >
              <Input
                id="m-value"
                type="number"
                inputMode="decimal"
                step="any"
                value={v.value}
                onChange={set("value")}
                className="num"
              />
            </Field>
          ) : (
            <div className="flex items-center justify-between gap-4 sm:col-span-2">
              <label htmlFor="m-passed" className="text-[14px]">
                <span className="font-medium">Check passed</span>
                <span className="block text-[13px] text-muted">Switch off when the check failed.</span>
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
              <StatusPill tone={ok ? "good" : "bad"}>{ok ? "Within limit" : "Outside limit"}</StatusPill>
              {!ok ? <span className="text-muted">You will be asked to take corrective action.</span> : null}
            </div>
          ) : null}
          <Field label="Measured by" required htmlFor="m-by">
            <Input id="m-by" value={v.measured_by} onChange={set("measured_by")} />
          </Field>
          <Field label="Measured at" required htmlFor="m-at">
            <Input id="m-at" type="datetime-local" value={v.measured_at} onChange={set("measured_at")} />
          </Field>
          <Field label="Note" htmlFor="m-note" className="sm:col-span-2">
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
        aria-label={`Measurements compared with the limit ${limitText(cp)}`}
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
          {formatShortDate(pts[0].measured_at.slice(0, 10))} to{" "}
          {formatShortDate(pts[pts.length - 1].measured_at.slice(0, 10))}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 border-t border-dashed border-bad" aria-hidden />
          Limit {limitText(cp)}
        </span>
      </div>
    </div>
  );
}
