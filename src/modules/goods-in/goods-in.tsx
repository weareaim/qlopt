import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Delivery, Supplier } from "@/domain/types";
import { SUPPLIER_STATUS } from "@/domain/status";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormFields, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusDot, StatusPill } from "@/components/ui/status";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { DELIVERY_STATUS, deliveryChecks, type DeliveryCheck } from "../suppliers/rules";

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
        title="Goods in"
        description="Every delivery checked against supplier approval and certificates."
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Register delivery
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
          { value: "all", label: "All", count: all.length },
          { value: "flagged", label: "To check", count: all.filter(groups.flagged).length },
          { value: "on_hold", label: "On hold", count: all.filter(groups.on_hold).length },
          { value: "rejected", label: "Rejected" },
        ]}
        placeholder="Search deliveries"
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
                  sup?.name ?? "Unknown supplier",
                  `batch ${d.batch}`,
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
          title="No deliveries here"
          text="Deliveries you register at goods in appear in this list."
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
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const supplierOptions = list.map((s) => ({
    value: s.id,
    label: s.status === "approved" ? s.name : `${s.name} (${SUPPLIER_STATUS[s.status].label.toLowerCase()})`,
  }));

  const fields: FieldDef[] = [
    {
      name: "supplier_id",
      label: "Supplier",
      type: "select",
      options: supplierOptions,
      required: true,
      wide: true,
    },
    { name: "material", label: "Material", type: "text", required: true, wide: true },
    { name: "batch", label: "Batch", type: "text", required: true },
    { name: "received_on", label: "Received on", type: "date", required: true },
    { name: "quantity", label: "Quantity", type: "number" },
    { name: "unit", label: "Unit", type: "select", options: UNIT_OPTIONS },
    {
      name: "temperature",
      label: "Temperature (°C)",
      type: "number",
      step: "0.1",
      hint: "For chilled or frozen goods.",
    },
    { name: "certificate_received", label: "Certificate of analysis received", type: "switch" },
  ];

  const supplier = values.supplier_id ? byId.get(String(values.supplier_id)) : undefined;
  const checks = supplier
    ? deliveryChecks(supplier, {
        received_on: String(values.received_on || today()),
        certificate_received: Boolean(values.certificate_received),
      })
    : null;
  const failing = checks?.filter((c) => !c.ok).length ?? 0;

  const submit = async () => {
    const e = validate(fields, values);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const row = await insert.mutateAsync({
        ...(values as Partial<Delivery>),
        certificate_received: Boolean(values.certificate_received),
        status: "accepted",
        received_by: me.full_name,
      });
      toast.success(`${row.number} registered`);
      onOpenChange(false);
      void navigate({ to: "/goods-in/$id", params: { id: row.id } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Register delivery"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Register delivery"}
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
          onChange={(n, v) => setValues((p) => ({ ...p, [n]: v }))}
          errors={errors}
        />
        <button type="submit" className="hidden" />
      </form>
      {checks ? (
        <div className="mt-5 rounded-[var(--radius-control)] border border-line bg-background p-4">
          <p className="mb-3 text-[13px] font-medium">
            {failing
              ? `${failing} ${failing === 1 ? "check needs" : "checks need"} attention`
              : "All checks passed"}
          </p>
          <Checklist checks={checks} />
          {failing ? (
            <p className="mt-3 text-[13px] text-muted">
              You can still register it, then place it on hold from the delivery.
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
  const holds = useRows("holds", { eq: { source_id: id } });
  const [sheet, setSheet] = React.useState<null | "hold" | "reject">(null);

  if (q.isLoading) return <Loading />;
  if (!d) return <NotFound what="Delivery" back={{ to: "/goods-in", label: "Goods in" }} />;

  const supplier = supplierQ.data;
  const checks = supplierQ.isLoading ? [] : deliveryChecks(supplier, d);
  const hold = (holds.data ?? []).find((h) => h.source_type === "deliveries");
  const canAct = d.status === "accepted" && can("records.edit");
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/goods-in", label: "Goods in" }}
        eyebrow={<span className="num">{d.number}</span>}
        title={d.material}
        actions={
          <StatusPill tone={DELIVERY_STATUS[d.status].tone}>{DELIVERY_STATUS[d.status].label}</StatusPill>
        }
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  {
                    label: "Supplier",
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
                  { label: "Batch", value: <span className="num">{d.batch}</span> },
                  { label: "Quantity", value: qty(d) ?? "-" },
                  {
                    label: "Temperature",
                    value: d.temperature !== null ? `${d.temperature} °C` : "Not measured",
                  },
                  { label: "Received on", value: formatDate(d.received_on) },
                  { label: "Received by", value: d.received_by ?? "-" },
                  {
                    label: "Certificate of analysis",
                    value: d.certificate_received ? "Received" : "Missing",
                  },
                  ...(hold
                    ? [
                        {
                          label: "Hold",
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
            <Section title="Checks">
              <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-4 md:p-5">
                <Checklist checks={checks} />
              </div>
            </Section>
          </>
        }
        side={
          <>
            {canAct ? (
              <SideBlock title="Decision">
                <div className="flex flex-col gap-2">
                  <p className="mb-1 text-[14px]">
                    {checks.some((c) => !c.ok)
                      ? "One or more checks failed. Hold or reject the goods."
                      : "All checks passed."}
                  </p>
                  <Button variant="secondary" onClick={() => setSheet("hold")}>
                    Place on hold
                  </Button>
                  <Button variant="danger" onClick={() => setSheet("reject")}>
                    Reject delivery
                  </Button>
                </div>
              </SideBlock>
            ) : null}
            <SideBlock title="History">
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
      toast.success(`${hold.number} created, delivery on hold`);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Place on hold"
      description={`Batch ${delivery.batch} stays blocked until quality decides.`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!reason.trim() || busy} onClick={submit}>
            {busy ? "Saving…" : "Place on hold"}
          </Button>
        </>
      }
    >
      <Field label="Reason" htmlFor="hold-reason" required>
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
      toast.success(`${delivery.number} rejected`);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Reject delivery"
      description="Rejected goods go back to the supplier. The note is kept in the history."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!note.trim() || busy} onClick={submit}>
            {busy ? "Saving…" : "Reject delivery"}
          </Button>
        </>
      }
    >
      <Field label="Note" htmlFor="rej-note" required>
        <Textarea
          id="rej-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Temperature 9.4 °C at arrival, returned with the driver"
        />
      </Field>
    </Sheet>
  );
}
