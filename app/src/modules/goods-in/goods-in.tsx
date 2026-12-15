import * as React from "react";
import { useOpenForDocument } from "@/app/ai-forms";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Delivery, Supplier } from "@/domain/types";
import { SUPPLIER_STATUS } from "@/domain/status";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import {
  AiUploadBar,
  linkExtraction,
  type DocumentUpload,
  type Extraction,
} from "@/components/app/ai-upload";
import { FormFields, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusDot, StatusPill } from "@/components/ui/status";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { DELIVERY_STATUS, deliveryChecks, type DeliveryCheck } from "../suppliers/rules";
import { dossierOf, useDossierData } from "../suppliers/dossier";
import { useMaterialSuggestions } from "@/app/smart";
import { NewActionSheet } from "@/modules/actions/actions";
import { tr, trn } from "@/lib/i18n";

/** Delivery patch with a rejection note. Needs a `status_note` column (see report). */
type DeliveryPatch = Partial<Delivery> & { status_note?: string };

const UNIT_OPTIONS = ["kg", "g", "l", "pcs", "boxes", "pallets"].map((u) => ({ value: u, label: u }));

function qty(d: Pick<Delivery, "quantity" | "unit">) {
  if (d.quantity === null || d.quantity === undefined) return null;
  return `${d.quantity.toLocaleString("en-GB")} ${d.unit ?? ""}`.trim();
}

function isFlagged(d: Delivery, supplier: Supplier | undefined) {
  return !d.certificate_received || !supplier || supplier.status !== "approved";
}

function useSupplierMap() {
  const q = useRows("suppliers", { order: { column: "name" } });
  const list = q.data ?? [];
  const byId = React.useMemo(() => new Map(list.map((s) => [s.id, s])), [list]);
  return { list, byId };
}

export function GoodsInPage() {
  const { can } = useReadySession();
  const rows = useRows("deliveries", { order: { column: "received_on", ascending: false } });
  const { byId } = useSupplierMap();
  const [filter, setFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("goods-in.delivery", () => setCreating(true));
  const all = rows.data ?? [];

  const groups: Record<string, (d: Delivery) => boolean> = {
    all: () => true,
    flagged: (d) => d.status === "accepted" && isFlagged(d, byId.get(d.supplier_id)),
    on_hold: (d) => d.status === "on_hold",
    rejected: (d) => d.status === "rejected",
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (d: Delivery) => `${d.number} ${d.material} ${d.batch} ${byId.get(d.supplier_id)?.name ?? ""}`,
      [byId],
    ),
  );

  return (
    <Page>
      <PageHeader
        title={tr("Goods in")}
        description={tr("Every delivery checked for supplier approval and certificates.")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Register delivery")}
            </Button>
          ) : null
        }
      />
      <ListToolbar
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={setFilter}
        filters={[
          { value: "all", label: tr("All"), count: all.length },
          { value: "flagged", label: tr("To check"), count: all.filter(groups.flagged).length },
          { value: "on_hold", label: tr("On hold"), count: all.filter(groups.on_hold).length },
          { value: "rejected", label: tr("Rejected") },
        ]}
        placeholder={tr("Search deliveries")}
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((d) => {
            const sup = byId.get(d.supplier_id);
            return (
              <RecordRow
                key={d.id}
                to="/goods-in/$id"
                params={{ id: d.id }}
                reference={d.number}
                title={d.material}
                meta={[
                  sup?.name ?? tr("Unknown supplier"),
                  tr("batch {batch}", { batch: d.batch }),
                  qty(d),
                  formatShortDate(d.received_on),
                  d.temperature !== null ? `${d.temperature} °C` : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
                status={DELIVERY_STATUS[d.status]}
                tone={isFlagged(d, sup) && d.status === "accepted" ? "warn" : undefined}
              />
            );
          })}
        </RecordList>
      ) : (
        <EmptyState
          title={tr("No deliveries here")}
          text={tr("Deliveries you register at goods in appear in this list.")}
        />
      )}
      <RegisterDeliverySheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function Checklist({ checks }: { checks: DeliveryCheck[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {checks.map((c) => (
        <li key={c.key} className="flex items-start gap-2.5 text-[14px]">
          <StatusDot tone={c.ok ? "good" : "bad"} className="mt-[7px]" />
          <span className={c.ok ? undefined : "text-bad"}>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

function RegisterDeliverySheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { me } = useReadySession();
  const { list, byId } = useSupplierMap();
  const { insert } = useTable("deliveries");
  const deliveries = useRows("deliveries").data ?? [];
  const allMaterials = useMaterialSuggestions();
  const navigate = useNavigate();
  const initial = (): FormValues => ({ received_on: today(), unit: "kg", certificate_received: true });
  const [values, setValues] = React.useState<FormValues>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues(initial());
      setErrors({});
    }
  }, [open]);

  const supplierOptions = list.map((s) => ({
    value: s.id,
    label: s.status === "approved" ? s.name : `${s.name} (${SUPPLIER_STATUS[s.status].label.toLowerCase()})`,
  }));

  const fields: FieldDef[] = [
    {
      name: "supplier_id",
      label: tr("Supplier"),
      type: "select",
      options: supplierOptions,
      required: true,
      wide: true,
    },
    {
      name: "material",
      label: tr("Material"),
      type: "text",
      required: true,
      wide: true,
      // The chosen supplier's materials first, then everything delivered before.
      suggestions: [
        ...new Set([
          ...(values.supplier_id ? (byId.get(String(values.supplier_id))?.materials ?? []) : []),
          ...allMaterials,
        ]),
      ],
    },
    { name: "batch", label: tr("Batch"), type: "text", required: true },
    { name: "received_on", label: tr("Received on"), type: "date", required: true },
    { name: "quantity", label: tr("Quantity"), type: "number" },
    { name: "unit", label: tr("Unit"), type: "select", options: UNIT_OPTIONS },
    {
      name: "temperature",
      label: tr("Temperature (°C)"),
      type: "number",
      step: "0.1",
      hint: tr("For chilled or frozen goods."),
    },
    { name: "certificate_received", label: tr("Certificate of analysis received"), type: "switch" },
  ];

  const supplier = values.supplier_id ? byId.get(String(values.supplier_id)) : undefined;
  const dossierData = useDossierData();
  const checks = supplier
    ? deliveryChecks(
        supplier,
        {
          received_on: String(values.received_on || today()),
          certificate_received: Boolean(values.certificate_received),
        },
        dossierOf(supplier, dossierData, String(values.received_on || today())),
      )
    : null;
  const failing = checks?.filter((c) => !c.ok).length ?? 0;

  const extraction = React.useRef<Extraction | null>(null);
  React.useEffect(() => {
    if (open) extraction.current = null;
  }, [open]);

  /** Saves with these values; throws when that fails. Used by the button and the document upload. */
  const save = async (v: FormValues) => {
    const e = validate(fields, v);
    setErrors(e);
    if (Object.keys(e).length) throw new Error(tr("Fill in the required fields."));
    setBusy(true);
    try {
      const row = await insert.mutateAsync({
        ...(v as Partial<Delivery>),
        certificate_received: Boolean(v.certificate_received),
        status: "accepted",
        received_by: me.full_name,
      });
      await linkExtraction(extraction.current, "deliveries", row);
      toast.success(tr("{number} registered", { number: row.number }));
      onOpenChange(false);
      void navigate({ to: "/goods-in/$id", params: { id: row.id } });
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

  const upload: DocumentUpload = {
    form: "goods-in.delivery",
    table: "deliveries",
    profile: {
      entity:
        "an incoming delivery of raw materials or packaging: supplier, material, batch, date, quantity, unit and temperature",
      accepts: [
        "delivery note",
        "CMR or consignment note",
        "packing list",
        "certificate of analysis",
        "goods receipt form",
      ],
      instructions:
        "supplier_id: the supplier that sent the goods (not the carrier), matched by name to the listed options; null when not listed. " +
        "If the document lists several materials, read only the first line. " +
        "received_on: the delivery date; null when only an order or dispatch date is shown. " +
        "temperature: only a measured product or load temperature, not a storage instruction. " +
        "certificate_received: true when the document is or includes a certificate of analysis for these goods, otherwise false.",
    },
    blockAutoSave: (v, read) => {
      if (!read.includes("certificate_received"))
        return tr("Not saved automatically: confirm whether a certificate of analysis came with the goods.");
      const s = v.supplier_id ? byId.get(String(v.supplier_id)) : undefined;
      const failing = s
        ? deliveryChecks(
            s,
            {
              received_on: String(v.received_on || today()),
              certificate_received: Boolean(v.certificate_received),
            },
            dossierOf(s, dossierData, String(v.received_on || today())),
          ).filter((c) => !c.ok).length
        : 1;
      return failing
        ? trn(
            failing,
            "Not saved automatically: {n} check needs attention.",
            "Not saved automatically: {n} checks need attention.",
          )
        : null;
    },
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Register delivery")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? tr("Saving…") : tr("Register delivery")}
          </Button>
        </>
      }
    >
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
      />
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
              // Picking a material fills in the supplier and unit of its last delivery.
              if (n === "material" && typeof v === "string") {
                const last = [...deliveries]
                  .filter((d) => d.material.toLowerCase() === v.trim().toLowerCase())
                  .sort((a, b) => (a.received_on < b.received_on ? 1 : -1))[0];
                if (last) {
                  if (!p.supplier_id) next.supplier_id = last.supplier_id;
                  if (last.unit) next.unit = last.unit;
                } else if (!p.supplier_id) {
                  const supplier = list.find((s) =>
                    (s.materials ?? []).some((m) => m.toLowerCase() === v.trim().toLowerCase()),
                  );
                  if (supplier) next.supplier_id = supplier.id;
                }
              }
              return next;
            })
          }
          errors={errors}
        />
        <button type="submit" className="hidden" />
      </form>
      {checks ? (
        <div className="mt-5 rounded-[var(--radius-control)] border border-line bg-background p-4">
          <p className="mb-3 text-[13px] font-medium">
            {failing
              ? trn(failing, "{n} check needs attention", "{n} checks need attention")
              : tr("All checks passed")}
          </p>
          <Checklist checks={checks} />
          {failing ? (
            <p className="mt-3 text-[13px] text-muted">
              {tr("You can still register it, then place it on hold from the delivery.")}
            </p>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

export function DeliveryDetailPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const q = useRow("deliveries", id);
  const d = q.data;
  const supplierQ = useRow("suppliers", d?.supplier_id);
  const dossierData = useDossierData();
  const holds = useRows("holds", { eq: { source_id: id } });
  const [sheet, setSheet] = React.useState<null | "hold" | "reject">(null);
  const [creatingAction, setCreatingAction] = React.useState(false);

  if (q.isLoading) return <PageLoading />;
  if (!d) return <NotFound what={tr("Delivery")} back={{ to: "/goods-in", label: tr("Goods in") }} />;

  const supplier = supplierQ.data;
  const checks = supplierQ.isLoading
    ? []
    : deliveryChecks(supplier, d, supplier ? dossierOf(supplier, dossierData, d.received_on) : undefined);
  const hold = (holds.data ?? []).find((h) => h.source_type === "deliveries");
  const canAct = d.status === "accepted" && can("records.edit");
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/goods-in", label: tr("Goods in") }}
        eyebrow={<span className="num">{d.number}</span>}
        title={d.material}
        actions={
          <div className="flex items-center gap-2">
            <StatusPill tone={DELIVERY_STATUS[d.status].tone}>{DELIVERY_STATUS[d.status].label}</StatusPill>
            {can("records.edit") ? (
              <Button variant="secondary" onClick={() => setCreatingAction(true)}>
                {tr("Create action")}
              </Button>
            ) : null}
          </div>
        }
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  {
                    label: tr("Supplier"),
                    value: supplier ? (
                      <Link
                        to="/suppliers/$id"
                        params={{ id: supplier.id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {supplier.name}
                      </Link>
                    ) : (
                      "-"
                    ),
                  },
                  { label: tr("Batch"), value: <span className="num">{d.batch}</span> },
                  { label: tr("Quantity"), value: qty(d) ?? "-" },
                  {
                    label: tr("Temperature"),
                    value: d.temperature !== null ? `${d.temperature} °C` : tr("Not measured"),
                  },
                  { label: tr("Received on"), value: formatDate(d.received_on) },
                  { label: tr("Received by"), value: d.received_by ?? "-" },
                  {
                    label: tr("Certificate of analysis"),
                    value: d.certificate_received ? tr("Received") : tr("Missing"),
                  },
                  ...(hold
                    ? [
                        {
                          label: tr("Hold"),
                          value: (
                            <Link
                              to="/holds/$id"
                              params={{ id: hold.id }}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {hold.number}
                            </Link>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </Section>
            <Section title={tr("Checks")}>
              <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-4 md:p-5">
                <Checklist checks={checks} />
              </div>
            </Section>
          </>
        }
        side={
          <>
            {canAct ? (
              <SideBlock title={tr("Decision")}>
                <div className="flex flex-col gap-2">
                  <p className="mb-1 text-[14px]">
                    {checks.some((c) => !c.ok)
                      ? tr("One or more checks failed. Hold or reject the goods.")
                      : tr("All checks passed.")}
                  </p>
                  <Button variant="secondary" onClick={() => setSheet("hold")}>
                    {tr("Place on hold")}
                  </Button>
                  <Button variant="danger" onClick={() => setSheet("reject")}>
                    {tr("Reject delivery")}
                  </Button>
                </div>
              </SideBlock>
            ) : null}
            <SideBlock title={tr("History")}>
              <AuditTrail table="deliveries" id={d.id} />
            </SideBlock>
          </>
        }
      />
      <HoldSheet
        delivery={d}
        supplier={supplier ?? undefined}
        checks={checks}
        open={sheet === "hold"}
        onOpenChange={close}
      />
      <RejectSheet delivery={d} open={sheet === "reject"} onOpenChange={close} />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{ source_type: "deliveries", source_id: d.id, source_label: d.number }}
      />
    </Page>
  );
}

function HoldSheet({
  delivery,
  supplier,
  checks,
  open,
  onOpenChange,
}: {
  delivery: Delivery;
  supplier: Supplier | undefined;
  checks: DeliveryCheck[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const holds = useTable("holds");
  const deliveries = useTable("deliveries");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      const failed = checks.filter((c) => !c.ok).map((c) => c.text);
      setReason(failed.length ? `${failed.join(". ")}.` : "");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setBusy(true);
    try {
      const hold = await holds.insert.mutateAsync({
        item: delivery.material,
        item_kind: supplier?.kind === "Packaging" ? "packaging" : "raw_material",
        batch: delivery.batch,
        quantity: delivery.quantity,
        unit: delivery.unit,
        location: null,
        reason: reason.trim(),
        source_type: "deliveries",
        source_id: delivery.id,
        source_label: delivery.number,
        status: "on_hold",
        decision_note: null,
        decided_by: null,
        decided_at: null,
        created_by_agent: false,
      });
      await deliveries.update.mutateAsync({ id: delivery.id, patch: { status: "on_hold" } });
      toast.success(tr("{number} created, delivery on hold", { number: hold.number }));
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Place on hold")}
      description={tr("Batch {batch} stays blocked until quality decides.", { batch: delivery.batch })}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={!reason.trim() || busy} onClick={submit}>
            {busy ? tr("Saving…") : tr("Place on hold")}
          </Button>
        </>
      }
    >
      <Field label={tr("Reason")} htmlFor="hold-reason" required>
        <Textarea id="hold-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Sheet>
  );
}

function RejectSheet({
  delivery,
  open,
  onOpenChange,
}: {
  delivery: Delivery;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("deliveries");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) setNote("");
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      const patch: DeliveryPatch = { status: "rejected", status_note: note.trim() };
      await update.mutateAsync({ id: delivery.id, patch: patch as Partial<Delivery> });
      toast.success(tr("{number} rejected", { number: delivery.number }));
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Reject delivery")}
      description={tr("Rejected goods go back to the supplier. The note is kept in the history.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button variant="danger" disabled={!note.trim() || busy} onClick={submit}>
            {busy ? tr("Saving…") : tr("Reject delivery")}
          </Button>
        </>
      }
    >
      <Field label={tr("Note")} htmlFor="rej-note" required>
        <Textarea
          id="rej-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr("e.g. Temperature 9.4 °C at arrival, returned with the driver")}
        />
      </Field>
    </Sheet>
  );
}
