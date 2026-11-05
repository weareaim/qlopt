import * as React from "react";
import { toast } from "sonner";
import { addMonths, format, parseISO } from "date-fns";
import type { Equipment } from "@/domain/types";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormFields, FormSheet, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill, type Tone } from "@/components/ui/status";
import { daysFromToday, formatDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tr, trn } from "@/lib/i18n";

/** Calibration patch with the result and certificate reference. Needs two columns (see report). */
type CalibrationPatch = Partial<Equipment> & {
  last_calibration_passed?: boolean;
  last_certificate_ref?: string | null;
};

const DUE_SOON_DAYS = 30;

function dueDays(e: Equipment) {
  return e.next_due_on ? daysFromToday(e.next_due_on) : null;
}
const isOverdue = (e: Equipment) => e.active && (dueDays(e) ?? 1) < 0;
const isDueSoon = (e: Equipment) => {
  const d = dueDays(e);
  return e.active && d !== null && d >= 0 && d <= DUE_SOON_DAYS;
};

function calibrationLabel(e: Equipment) {
  const d = dueDays(e);
  if (d === null) return tr("No calibration planned");
  if (d < 0) return trn(-d, "{n} day overdue", "{n} days overdue");
  if (d === 0) return tr("Calibration due today");
  if (d === 1) return tr("Calibration due tomorrow");
  return tr("Calibration due in {n} days", { n: d });
}

function calibrationState(e: Equipment): { label: string; tone: Tone } {
  if (!e.active) return { label: tr("Out of use"), tone: "neutral" };
  if (isOverdue(e)) return { label: tr("Overdue"), tone: "bad" };
  if (isDueSoon(e)) return { label: tr("Due soon"), tone: "warn" };
  return { label: tr("Calibrated"), tone: "good" };
}

function nextDue(date: string, months: number) {
  return format(addMonths(parseISO(date), months), "yyyy-MM-dd");
}

export function EquipmentPage() {
  const rows = useRows("equipment", { order: { column: "next_due_on" } });
  const [filter, setFilter] = React.useState("due");
  const [query, setQuery] = React.useState("");
  const all = rows.data ?? [];

  const groups: Record<string, (e: Equipment) => boolean> = {
    due: isDueSoon,
    overdue: isOverdue,
    all: () => true,
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback((e: Equipment) => `${e.code} ${e.name} ${e.kind} ${e.location ?? ""}`, []),
  );

  return (
    <Page>
      <PageHeader
        title={tr("Equipment")}
        description={tr("Measuring equipment and when it needs calibration.")}
      />
      <ListToolbar
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={setFilter}
        filters={[
          { value: "due", label: tr("Due soon"), count: all.filter(isDueSoon).length },
          { value: "overdue", label: tr("Overdue"), count: all.filter(isOverdue).length },
          { value: "all", label: tr("All"), count: all.length },
        ]}
        placeholder={tr("Search equipment")}
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((e) => (
            <RecordRow
              key={e.id}
              to="/equipment/$id"
              params={{ id: e.id }}
              reference={e.code}
              title={e.name}
              meta={
                <>
                  {[tr(e.kind), e.location, e.tolerance].filter(Boolean).join(", ")}
                  <span
                    className={cn(
                      "block truncate",
                      isOverdue(e) ? "text-bad" : isDueSoon(e) ? "text-warn" : undefined,
                    )}
                  >
                    {e.active ? calibrationLabel(e) : tr("Out of use")}
                  </span>
                </>
              }
              tone={isOverdue(e) ? "bad" : undefined}
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          title={
            filter === "overdue"
              ? tr("Nothing overdue")
              : filter === "due"
                ? tr("Nothing due in the next 30 days")
                : tr("No equipment yet")
          }
          text={tr("Equipment that needs calibration appears here when it is due.")}
        />
      )}
    </Page>
  );
}

export function EquipmentDetailPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const q = useRow("equipment", id);
  const [sheet, setSheet] = React.useState<null | "calibrate" | "edit">(null);
  const e = q.data;

  if (q.isLoading) return <Loading />;
  if (!e) return <NotFound what={tr("Equipment")} back={{ to: "/equipment", label: tr("Equipment") }} />;

  const state = calibrationState(e);
  const extra = e as CalibrationPatch;
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/equipment", label: tr("Equipment") }}
        eyebrow={<span className="num">{e.code}</span>}
        title={e.name}
        actions={<StatusPill tone={state.tone}>{state.label}</StatusPill>}
      />
      <DetailLayout
        main={
          <Section>
            <Facts
              items={[
                { label: tr("Kind"), value: tr(e.kind) },
                { label: tr("Location"), value: e.location ?? "-" },
                { label: tr("Tolerance"), value: e.tolerance ?? "-" },
                {
                  label: tr("Calibration interval"),
                  value: trn(e.interval_months, "Every month", "Every {n} months"),
                },
                { label: tr("Last calibrated"), value: formatDate(e.last_calibrated_on) },
                {
                  label: tr("Next due"),
                  value: e.next_due_on ? (
                    <span className={isOverdue(e) ? "text-bad" : undefined}>
                      {formatDate(e.next_due_on)} ({calibrationLabel(e).toLowerCase()})
                    </span>
                  ) : (
                    "-"
                  ),
                },
                ...(extra.last_calibration_passed !== undefined
                  ? [
                      {
                        label: tr("Last result"),
                        value: extra.last_calibration_passed ? tr("Passed") : tr("Failed"),
                      },
                    ]
                  : []),
                ...(extra.last_certificate_ref
                  ? [{ label: tr("Certificate"), value: extra.last_certificate_ref }]
                  : []),
                { label: tr("In use"), value: e.active ? tr("Yes") : tr("No") },
              ]}
            />
          </Section>
        }
        side={
          <>
            {can("records.edit") ? (
              <SideBlock title={tr("Calibration")}>
                <div className="flex flex-col gap-2">
                  <p className={cn("mb-1 text-[14px]", isOverdue(e) && "text-bad")}>
                    {isOverdue(e)
                      ? tr("Calibration {label}.", { label: calibrationLabel(e) })
                      : `${calibrationLabel(e)}.`}
                  </p>
                  <Button onClick={() => setSheet("calibrate")}>{tr("Record calibration")}</Button>
                  <Button variant="secondary" onClick={() => setSheet("edit")}>
                    {tr("Edit details")}
                  </Button>
                </div>
              </SideBlock>
            ) : null}
            <SideBlock title={tr("History")}>
              <AuditTrail table="equipment" id={e.id} />
            </SideBlock>
          </>
        }
      />
      <CalibrationSheet equipment={e} open={sheet === "calibrate"} onOpenChange={close} />
      <EditEquipmentSheet equipment={e} open={sheet === "edit"} onOpenChange={close} />
    </Page>
  );
}

function CalibrationSheet({
  equipment,
  open,
  onOpenChange,
}: {
  equipment: Equipment;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("equipment");
  const initial = (): FormValues => ({ date: today(), passed: true, certificate_ref: null });
  const [values, setValues] = React.useState<FormValues>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues(initial());
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const fields: FieldDef[] = [
    { name: "date", label: tr("Calibrated on"), type: "date", required: true },
    {
      name: "certificate_ref",
      label: tr("Certificate reference"),
      type: "text",
      placeholder: "e.g. KAL-2026-118",
    },
    {
      name: "passed",
      label: tr("Within tolerance"),
      type: "switch",
      hint: tr("Tolerance {tolerance}.", { tolerance: equipment.tolerance ?? tr("not set") }),
    },
  ];
  const date = values.date ? String(values.date) : null;
  const passed = Boolean(values.passed);

  const submit = async () => {
    const e = validate(fields, values);
    setErrors(e);
    if (Object.keys(e).length || !date) return;
    setBusy(true);
    try {
      const patch: CalibrationPatch = {
        last_calibrated_on: date,
        next_due_on: nextDue(date, equipment.interval_months),
        last_calibration_passed: passed,
        last_certificate_ref: values.certificate_ref ? String(values.certificate_ref) : null,
      };
      await update.mutateAsync({ id: equipment.id, patch: patch as Partial<Equipment> });
      if (passed)
        toast.success(tr("Calibration recorded, next due {date}", { date: formatDate(patch.next_due_on) }));
      else
        toast.warning(
          tr("Calibration recorded as failed. Take the equipment out of use and check recent measurements."),
        );
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Record calibration")}
      description={`${equipment.code}, ${equipment.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? tr("Saving…") : tr("Save calibration")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit();
        }}
      >
        <FormFields
          fields={fields}
          values={values}
          onChange={(n, v) => setValues((p) => ({ ...p, [n]: v }))}
          errors={errors}
        />
        <button type="submit" className="hidden" />
      </form>
      {date ? (
        <p className={cn("mt-5 text-[14px]", passed ? "text-muted" : "text-bad")}>
          {passed
            ? tr("Next calibration due {date}.", {
                date: formatDate(nextDue(date, equipment.interval_months)),
              })
            : tr(
                "A failed calibration means measurements since the last check may be wrong. Consider a hold and an action.",
              )}
        </p>
      ) : null}
    </Sheet>
  );
}

function EditEquipmentSheet({
  equipment,
  open,
  onOpenChange,
}: {
  equipment: Equipment;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("equipment");
  const fields: FieldDef[] = [
    { name: "name", label: tr("Name"), type: "text", required: true, wide: true },
    { name: "code", label: tr("Code"), type: "text", required: true },
    { name: "kind", label: tr("Kind"), type: "text", required: true },
    { name: "location", label: tr("Location"), type: "text" },
    { name: "tolerance", label: tr("Tolerance"), type: "text" },
    {
      name: "interval_months",
      label: tr("Calibration interval (months)"),
      type: "number",
      required: true,
      step: "1",
    },
    { name: "next_due_on", label: tr("Next due"), type: "date" },
    {
      name: "active",
      label: tr("In use"),
      type: "switch",
      hint: tr("Equipment out of use is not planned for calibration."),
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Edit equipment")}
      fields={fields}
      initial={{
        name: equipment.name,
        code: equipment.code,
        kind: equipment.kind,
        location: equipment.location,
        tolerance: equipment.tolerance,
        interval_months: equipment.interval_months,
        next_due_on: equipment.next_due_on,
        active: equipment.active,
      }}
      submitLabel={tr("Save changes")}
      onSubmit={async (v) => {
        await update.mutateAsync({ id: equipment.id, patch: v as Partial<Equipment> });
        toast.success(tr("Equipment updated"));
      }}
    />
  );
}
