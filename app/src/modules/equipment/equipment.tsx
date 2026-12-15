import * as React from "react";
import { useOpenForDocument } from "@/app/ai-forms";
import { toast } from "sonner";
import { addMonths, format, parseISO } from "date-fns";
import type { Equipment } from "@/domain/types";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { AiUploadBar, linkExtraction, type Extraction } from "@/components/app/ai-upload";
import { FormFields, FormSheet, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill, type Tone } from "@/components/ui/status";
import { daysFromToday, formatDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EquipmentValidations } from "@/modules/machine-validation/machine-validation";
import { tr, trn } from "@/lib/i18n";
import { Plus } from "lucide-react";
import { useListOptions, useSuggestions } from "@/app/data";
import { addMonthsIso, equipmentPrefix, nextInSeries, useLocationSuggestions } from "@/app/smart";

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
  // A machine without a calibration date is not "calibrated": it has no calibration at all.
  if (!e.next_due_on) return { label: tr("In use"), tone: "neutral" };
  return { label: tr("Calibrated"), tone: "good" };
}

function nextDue(date: string, months: number) {
  return format(addMonths(parseISO(date), months), "yyyy-MM-dd");
}

export function EquipmentPage() {
  const { can } = useReadySession();
  const rows = useRows("equipment", { order: { column: "next_due_on" } });
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("equipment.new", () => setCreating(true));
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
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Add equipment")}
            </Button>
          ) : null
        }
      />
      <NewEquipmentSheet open={creating} onOpenChange={setCreating} />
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
  useOpenForDocument("equipment.calibration", () => setSheet("calibrate"));
  const e = q.data;

  if (q.isLoading) return <PageLoading />;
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
          <>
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
            {e.kind === "Machine" ? <EquipmentValidations equipmentId={e.id} /> : null}
          </>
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
  }, [open]);

  const fields: FieldDef[] = [
    { name: "date", label: tr("Calibrated on"), type: "date", required: true },
    {
      name: "certificate_ref",
      label: tr("Certificate reference"),
      type: "text",
      placeholder: `${tr("e.g.")} KAL-2026-118`,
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

  const extraction = React.useRef<Extraction | null>(null);
  React.useEffect(() => {
    if (open) extraction.current = null;
  }, [open]);

  /** Saves with these values; throws when that fails. Used by the button and the document upload. */
  const save = async (v: FormValues) => {
    const e = validate(fields, v);
    setErrors(e);
    const date = v.date ? String(v.date) : null;
    if (Object.keys(e).length || !date) throw new Error(tr("Fill in the required fields."));
    const passed = Boolean(v.passed);
    setBusy(true);
    try {
      const patch: CalibrationPatch = {
        last_calibrated_on: date,
        next_due_on: nextDue(date, equipment.interval_months),
        last_calibration_passed: passed,
        last_certificate_ref: v.certificate_ref ? String(v.certificate_ref) : null,
      };
      await update.mutateAsync({ id: equipment.id, patch: patch as Partial<Equipment> });
      await linkExtraction(extraction.current, "equipment", equipment);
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

  const submit = async () => {
    try {
      await save(values);
    } catch {
      /* the fields show what is missing */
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
      <AiUploadBar
        upload={{
          form: "equipment.calibration",
          table: "equipment",
          profile: {
            entity: `a calibration of equipment ${equipment.code} (${equipment.name}, ${equipment.kind}), tolerance ${equipment.tolerance ?? "not set"}`,
            accepts: ["calibration certificate", "calibration report", "verification report"],
            instructions:
              "If the document is clearly for other equipment (another code, serial number or kind), set matches to false. " +
              "passed is true only when the document states the result is within tolerance or conform; false when it states out of tolerance or not conform; null when it does not say. " +
              "certificate_ref is the certificate or report number.",
          },
          blockAutoSave: (v, read) =>
            !read.includes("passed")
              ? tr(
                  "Not saved automatically: the document does not say whether the result is within tolerance.",
                )
              : v.passed === false
                ? tr("Not saved automatically: the calibration is out of tolerance.")
                : null,
        }}
        fields={fields}
        values={values}
        onApply={(v) => {
          setErrors({});
          setValues(v);
        }}
        saveWith={save}
        onExtraction={(x) => (extraction.current = x)}
      />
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
  const kinds = useSuggestions(["equipment", "kind"]);
  const locations = useLocationSuggestions();
  const fields: FieldDef[] = [
    { name: "name", label: tr("Name"), type: "text", required: true, wide: true },
    { name: "code", label: tr("Code"), type: "text", required: true },
    { name: "kind", label: tr("Kind"), type: "text", required: true, suggestions: kinds },
    { name: "location", label: tr("Location"), type: "text", suggestions: locations },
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

/** Code for new equipment: the prefix used for this kind so far, or one made from the kind (TH-03). */
function equipmentCode(kind: string, all: Equipment[]): string {
  const same = all.find(
    (e) => e.kind.toLowerCase() === kind.trim().toLowerCase() && /^[A-Z0-9]+-\d+$/i.test(e.code),
  );
  const prefix = same ? same.code.split("-")[0].toUpperCase() : equipmentPrefix(kind);
  return nextInSeries(
    prefix,
    "-",
    all.map((e) => e.code),
    2,
  );
}

function NewEquipmentSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { insert } = useTable("equipment");
  const all = useRows("equipment").data ?? [];
  const types = useListOptions("equipment_type");
  const locations = useLocationSuggestions();
  const fields: FieldDef[] = [
    {
      name: "kind",
      label: tr("Kind"),
      type: "text",
      required: true,
      suggestions: [...new Set([...types.map((t) => t.label), ...all.map((e) => e.kind)])],
    },
    { name: "name", label: tr("Name"), type: "text", required: true, wide: true },
    { name: "location", label: tr("Location"), type: "text", suggestions: locations },
    { name: "tolerance", label: tr("Tolerance"), type: "text", placeholder: "± 0.5 °C" },
    {
      name: "interval_months",
      label: tr("Calibration interval (months)"),
      type: "number",
      required: true,
      step: "1",
    },
    { name: "last_calibrated_on", label: tr("Last calibrated"), type: "date" },
    {
      name: "next_due_on",
      label: tr("Next due"),
      type: "date",
      hint: tr("Calculated from the last calibration and the interval."),
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Add equipment")}
      fields={fields}
      initial={{ interval_months: 12, last_calibrated_on: today(), next_due_on: addMonthsIso(today(), 12) }}
      derive={(v, changed) => {
        const out: FormValues = {};
        if (changed === "kind" && typeof v.kind === "string" && !v.name) out.name = v.kind;
        if (changed === "kind" && typeof v.kind === "string") {
          // Same kind as before: same interval and tolerance.
          const same = all.find((e) => e.kind.toLowerCase() === String(v.kind).trim().toLowerCase());
          if (same) {
            out.interval_months = same.interval_months;
            if (!v.tolerance && same.tolerance) out.tolerance = same.tolerance;
          }
        }
        const interval = Number(out.interval_months ?? v.interval_months);
        if (
          ["kind", "interval_months", "last_calibrated_on"].includes(changed) &&
          v.last_calibrated_on &&
          interval > 0
        )
          out.next_due_on = addMonthsIso(String(v.last_calibrated_on), interval);
        return out;
      }}
      children={(v) =>
        v.kind ? (
          <p className="mt-4 text-[13.5px] text-muted">
            {tr("This equipment gets the code {code}.", { code: equipmentCode(String(v.kind), all) })}
          </p>
        ) : null
      }
      submitLabel={tr("Add equipment")}
      upload={{
        form: "equipment.new",
        table: "equipment",
        profile: {
          entity:
            "a new piece of measuring or production equipment: kind, name, location, tolerance, calibration interval and last calibration",
          accepts: [
            "calibration certificate",
            "calibration report",
            "equipment data sheet",
            "purchase invoice of equipment",
          ],
          instructions:
            "kind is the general kind (thermometer, scale, pH meter). name is make and model or the name on the device. Read interval_months only when the document states a calibration interval.",
        },
      }}
      onSubmit={async (v) => {
        const row = await insert.mutateAsync({
          code: equipmentCode(String(v.kind), all),
          name: String(v.name).trim(),
          kind: String(v.kind).trim(),
          location: (v.location as string | null) || null,
          tolerance: (v.tolerance as string | null) || null,
          interval_months: Number(v.interval_months) || 12,
          last_calibrated_on: (v.last_calibrated_on as string | null) || null,
          next_due_on: (v.next_due_on as string | null) || null,
          active: true,
        });
        toast.success(tr("{code} added", { code: row.code }));
        return row;
      }}
    />
  );
}
