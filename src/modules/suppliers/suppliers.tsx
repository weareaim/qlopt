import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import type { Certificate, Supplier, SupplierStatus } from "@/domain/types";
import { COMPLAINT_STATUS, SUPPLIER_STATUS } from "@/domain/status";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusDot, StatusPill } from "@/components/ui/status";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DELIVERY_STATUS, RISK_LABEL, certHint, certState, scoreCategory } from "./rules";

const KIND_OPTIONS = ["Raw material", "Packaging", "Ingredient", "Service", "Logistics"].map((v) => ({
  value: v,
  label: v,
}));
const RISK_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const STATUS_OPTIONS: { value: SupplierStatus; label: string }[] = [
  { value: "approved", label: "Approved" },
  { value: "conditional", label: "Conditional" },
  { value: "blocked", label: "Blocked" },
];

/** Supplier patch with the reason for a status change. Needs a `status_note` column (see report). */
type SupplierPatch = Partial<Supplier> & { status_note?: string };

const toneText = {
  bad: "text-bad",
  warn: "text-warn",
  good: "text-good",
  neutral: "text-muted",
  primary: "text-primary",
} as const;

function supplierMeta(s: Supplier) {
  return [s.kind, s.materials.join(", "), s.country, RISK_LABEL[s.risk].toLowerCase()]
    .filter(Boolean)
    .join(", ");
}

export function SuppliersPage() {
  const { can } = useReadySession();
  const rows = useRows("suppliers", { order: { column: "name" } });
  const [filter, setFilter] = React.useState("approved");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const all = rows.data ?? [];
  const count = (s: SupplierStatus) => all.filter((r) => r.status === s).length;

  const filtered = useFilteredRows(
    filter === "all" ? all : all.filter((s) => s.status === filter),
    query,
    React.useCallback((s: Supplier) => `${s.name} ${s.kind} ${s.materials.join(" ")} ${s.country ?? ""}`, []),
  );

  return (
    <Page>
      <PageHeader
        title="Suppliers"
        description="Approved suppliers, their certificates and how they perform."
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Add supplier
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
          { value: "approved", label: "Approved", count: count("approved") },
          { value: "conditional", label: "Conditional", count: count("conditional") },
          { value: "blocked", label: "Blocked", count: count("blocked") },
          { value: "all", label: "All", count: all.length },
        ]}
        placeholder="Search suppliers"
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((s) => {
            const hint = certHint(s);
            return (
              <RecordRow
                key={s.id}
                to="/suppliers/$id"
                params={{ id: s.id }}
                title={s.name}
                meta={
                  <>
                    {supplierMeta(s)}
                    {hint ? (
                      <span className={cn("block truncate", toneText[hint.tone])}>{hint.text}</span>
                    ) : null}
                  </>
                }
                status={SUPPLIER_STATUS[s.status]}
              />
            );
          })}
        </RecordList>
      ) : (
        <EmptyState
          title="No suppliers here"
          text="Suppliers you add appear in this list with their approval status."
        />
      )}
      <NewSupplierSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function NewSupplierSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { insert } = useTable("suppliers");
  const navigate = useNavigate();
  const fields: FieldDef[] = [
    { name: "name", label: "Name", type: "text", required: true, wide: true },
    { name: "kind", label: "Kind", type: "select", options: KIND_OPTIONS, required: true },
    { name: "risk", label: "Risk", type: "select", options: RISK_OPTIONS, required: true },
    {
      name: "materials",
      label: "Materials",
      type: "text",
      placeholder: "e.g. Basil, Paprika",
      hint: "Separate with commas.",
      wide: true,
    },
    { name: "country", label: "Country", type: "text" },
    { name: "contact_email", label: "Quality contact email", type: "email" },
    { name: "specification_valid_until", label: "Specification valid until", type: "date" },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add supplier"
      description="New suppliers start as conditional until quality approves them."
      fields={fields}
      initial={{ kind: "Raw material", risk: "medium" }}
      submitLabel="Add supplier"
      onSubmit={async (v) => {
        const materials = String(v.materials ?? "")
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean);
        const row = await insert.mutateAsync({
          ...(v as Partial<Supplier>),
          materials,
          status: "conditional",
          certificates: [],
          score: null,
          last_assessed_on: null,
          next_review_on: null,
        });
        toast.success(`${row.name} added`);
        void navigate({ to: "/suppliers/$id", params: { id: row.id } });
      }}
    />
  );
}

export function SupplierDetailPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const q = useRow("suppliers", id);
  const deliveries = useRows("deliveries", {
    eq: { supplier_id: id },
    order: { column: "received_on", ascending: false },
  });
  const complaints = useRows("complaints", { order: { column: "received_on", ascending: false } });
  const [sheet, setSheet] = React.useState<null | "assess" | "status" | "cert">(null);
  const s = q.data;

  if (q.isLoading) return <Loading />;
  if (!s) return <NotFound what="Supplier" back={{ to: "/suppliers", label: "Suppliers" }} />;

  const category = scoreCategory(s.score);
  const related = (complaints.data ?? []).filter((c) => c.party === s.name);
  const certs = [...(s.certificates ?? [])].sort((a, b) => a.valid_until.localeCompare(b.valid_until));
  const canApprove = can("suppliers.approve");
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/suppliers", label: "Suppliers" }}
        title={s.name}
        actions={
          <StatusPill tone={SUPPLIER_STATUS[s.status].tone}>{SUPPLIER_STATUS[s.status].label}</StatusPill>
        }
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: "Kind", value: s.kind },
                  { label: "Materials", value: s.materials.join(", ") || "-" },
                  { label: "Country", value: s.country ?? "-" },
                  { label: "Risk", value: RISK_LABEL[s.risk] },
                  {
                    label: "Contact",
                    value: s.contact_email ? (
                      <a
                        href={`mailto:${s.contact_email}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {s.contact_email}
                      </a>
                    ) : (
                      "-"
                    ),
                  },
                  { label: "Specification valid until", value: formatDate(s.specification_valid_until) },
                  { label: "Last assessed", value: formatDate(s.last_assessed_on) },
                  { label: "Next review", value: formatDate(s.next_review_on) },
                  {
                    label: "Score",
                    value:
                      s.score === null ? (
                        "Not assessed"
                      ) : (
                        <span className="num">
                          {s.score} of 40, category {category}
                        </span>
                      ),
                  },
                ]}
              />
            </Section>

            <Section
              title="Certificates"
              aside={
                can("records.edit") ? (
                  <Button variant="ghost" size="sm" onClick={() => setSheet("cert")}>
                    <Plus />
                    Add certificate
                  </Button>
                ) : null
              }
            >
              {certs.length ? (
                <ul className="divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-surface">
                  {certs.map((c, i) => {
                    const st = certState(c);
                    return (
                      <li key={`${c.scheme}-${i}`} className="flex items-center gap-3 px-4 py-3.5 md:px-5">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium">{c.scheme}</div>
                          <div
                            className={cn(
                              "text-[13.5px]",
                              st.tone === "good" ? "text-muted" : toneText[st.tone],
                            )}
                          >
                            {st.tone === "bad"
                              ? `Expired on ${formatDate(c.valid_until)}`
                              : `Valid until ${formatDate(c.valid_until)}`}
                          </div>
                        </div>
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState
                  title="No certificates on file"
                  text="Add the supplier's food safety certificate so goods in can check it."
                />
              )}
            </Section>

            <Section
              title="Deliveries"
              aside={deliveries.data?.length ? `${deliveries.data.length} recorded` : undefined}
            >
              {deliveries.data?.length ? (
                <RecordList>
                  {deliveries.data.map((d) => (
                    <RecordRow
                      key={d.id}
                      to="/goods-in/$id"
                      params={{ id: d.id }}
                      reference={d.number}
                      title={d.material}
                      meta={[`Batch ${d.batch}`, formatShortDate(d.received_on)].join(", ")}
                      status={DELIVERY_STATUS[d.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">No deliveries from this supplier yet.</p>
              )}
            </Section>

            <Section title="Complaints">
              {related.length ? (
                <RecordList>
                  {related.map((c) => (
                    <RecordRow
                      key={c.id}
                      to="/complaints/$id"
                      params={{ id: c.id }}
                      reference={c.number}
                      title={c.product}
                      meta={[c.category, formatShortDate(c.received_on)].join(", ")}
                      status={COMPLAINT_STATUS[c.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">No complaints about this supplier.</p>
              )}
            </Section>
          </>
        }
        side={
          <>
            <SideBlock title="Assessment">
              <div className="flex flex-col gap-3">
                {s.score !== null ? (
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-[32px] leading-none">{category}</span>
                    <span className="num text-[14px] text-muted">{s.score} of 40</span>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">Not assessed yet.</p>
                )}
                {s.next_review_on ? (
                  <p className={cn("text-[14px]", s.next_review_on < today() ? "text-bad" : "text-muted")}>
                    {s.next_review_on < today() ? "Review overdue since" : "Next review"}{" "}
                    {formatDate(s.next_review_on)}
                  </p>
                ) : null}
                {canApprove ? (
                  <div className="flex flex-col gap-2">
                    <Button variant="secondary" onClick={() => setSheet("assess")}>
                      Record assessment
                    </Button>
                    <Button variant="secondary" onClick={() => setSheet("status")}>
                      Change status
                    </Button>
                  </div>
                ) : null}
              </div>
            </SideBlock>
            <SideBlock title="History">
              <AuditTrail table="suppliers" id={s.id} />
            </SideBlock>
          </>
        }
      />
      <AssessmentSheet supplier={s} open={sheet === "assess"} onOpenChange={close} />
      <StatusSheet supplier={s} open={sheet === "status"} onOpenChange={close} />
      <CertificateSheet supplier={s} open={sheet === "cert"} onOpenChange={close} />
    </Page>
  );
}

const CRITERIA = [
  { key: "quality", label: "Quality of deliveries" },
  { key: "reliability", label: "Reliability" },
  { key: "documentation", label: "Documentation up to date" },
  { key: "communication", label: "Communication" },
] as const;
type Scores = Record<(typeof CRITERIA)[number]["key"], string>;

function AssessmentSheet({
  supplier,
  open,
  onOpenChange,
}: {
  supplier: Supplier;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("suppliers");
  const blank: Scores = { quality: "", reliability: "", documentation: "", communication: "" };
  const defaultNext = () => format(addMonths(parseISO(today()), 12), "yyyy-MM-dd");
  const [scores, setScores] = React.useState<Scores>(blank);
  const [next, setNext] = React.useState(defaultNext);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setScores(blank);
      setNext(defaultNext());
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const values = CRITERIA.map((c) => scores[c.key]);
  const complete = values.every((v) => v !== "" && Number(v) >= 0 && Number(v) <= 10);
  const total = values.reduce((sum, v) => sum + (v === "" ? 0 : Number(v)), 0);

  const submit = async () => {
    setBusy(true);
    try {
      await update.mutateAsync({
        id: supplier.id,
        patch: { score: total, last_assessed_on: today(), next_review_on: next || null },
      });
      toast.success(`Assessment recorded, category ${scoreCategory(total)}`);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Record assessment"
      description={`Score ${supplier.name} from 0 to 10 on each point.`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!complete || !next || busy} onClick={submit}>
            {busy ? "Saving…" : "Save assessment"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CRITERIA.map((c) => (
            <Field key={c.key} label={c.label} htmlFor={`sc-${c.key}`} required>
              <Input
                id={`sc-${c.key}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={10}
                step={1}
                value={scores[c.key]}
                onChange={(e) => {
                  const raw = e.target.value;
                  const n = raw === "" ? "" : String(Math.max(0, Math.min(10, Math.round(Number(raw)))));
                  setScores({ ...scores, [c.key]: n });
                }}
              />
            </Field>
          ))}
        </div>
        <div className="flex items-baseline justify-between rounded-[var(--radius-control)] bg-background px-4 py-3">
          <span className="text-[14px] text-muted">Total</span>
          <span className="text-[15px]">
            <span className="num font-medium">{total}</span> <span className="text-muted">of 40</span>
            {complete ? <span className="ml-2 font-medium">Category {scoreCategory(total)}</span> : null}
          </span>
        </div>
        <p className="text-[13px] text-muted">Category A from 38, B from 34, C from 30, D below 30.</p>
        <Field label="Next review" htmlFor="sc-next" required>
          <Input id="sc-next" type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function StatusSheet({
  supplier,
  open,
  onOpenChange,
}: {
  supplier: Supplier;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("suppliers");
  const [status, setStatus] = React.useState<SupplierStatus>(supplier.status);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setStatus(supplier.status);
      setReason("");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed = status !== supplier.status;
  const submit = async () => {
    setBusy(true);
    try {
      const patch: SupplierPatch = { status, status_note: reason.trim() };
      await update.mutateAsync({ id: supplier.id, patch: patch as Partial<Supplier> });
      toast.success(`${supplier.name} is now ${SUPPLIER_STATUS[status].label.toLowerCase()}`);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Change status"
      description="The reason is kept in the history of this supplier."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={status === "blocked" ? "danger" : "primary"}
            disabled={!changed || !reason.trim() || busy}
            onClick={submit}
          >
            {busy ? "Saving…" : status === "blocked" ? "Block supplier" : "Save status"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Status">
          {STATUS_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={status === o.value}
              onClick={() => setStatus(o.value)}
              className={cn(
                "flex h-12 items-center gap-3 rounded-[var(--radius-control)] border px-4 text-left text-[15px] transition-colors",
                status === o.value
                  ? "border-primary bg-primary-tint"
                  : "border-line-strong bg-surface hover:bg-background",
              )}
            >
              <StatusDot tone={SUPPLIER_STATUS[o.value].tone} />
              <span className="flex-1">{o.label}</span>
              {o.value === supplier.status ? <span className="text-[13px] text-muted">Current</span> : null}
            </button>
          ))}
        </div>
        <Field label="Reason" htmlFor="st-reason" required>
          <Textarea
            id="st-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Certificate renewed and audit report received"
          />
        </Field>
      </div>
    </Sheet>
  );
}

function CertificateSheet({
  supplier,
  open,
  onOpenChange,
}: {
  supplier: Supplier;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("suppliers");
  const fields: FieldDef[] = [
    {
      name: "scheme",
      label: "Scheme",
      type: "text",
      required: true,
      placeholder: "e.g. BRCGS Food 9",
      wide: true,
    },
    { name: "valid_until", label: "Valid until", type: "date", required: true },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add certificate"
      fields={fields}
      submitLabel="Add certificate"
      onSubmit={async (v) => {
        const cert: Certificate = { scheme: String(v.scheme).trim(), valid_until: String(v.valid_until) };
        await update.mutateAsync({
          id: supplier.id,
          patch: { certificates: [...(supplier.certificates ?? []), cert] },
        });
        toast.success(`${cert.scheme} added`);
      }}
    />
  );
}
