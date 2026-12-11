import * as React from "react";
import { AI_FORMS } from "@/app/ai-forms";
import { useOpenForDocument } from "@/app/ai-forms";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import type { Certificate, Supplier, SupplierStatus } from "@/domain/types";
import { COMPLAINT_STATUS, SUPPLIER_STATUS } from "@/domain/status";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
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
import { useSuggestions } from "@/app/data";
import { NewActionSheet } from "@/modules/actions/actions";
import { tr } from "@/lib/i18n";

const KIND_OPTIONS = ["Raw material", "Packaging", "Ingredient", "Service", "Logistics"].map((v) => ({
  value: v,
  get label() {
    return tr(v);
  },
}));
const RISK_OPTIONS = [
  {
    value: "low",
    get label() {
      return tr("Low");
    },
  },
  {
    value: "medium",
    get label() {
      return tr("Medium");
    },
  },
  {
    value: "high",
    get label() {
      return tr("High");
    },
  },
];
const STATUS_OPTIONS: { value: SupplierStatus; label: string }[] = [
  {
    value: "approved",
    get label() {
      return tr("Approved");
    },
  },
  {
    value: "conditional",
    get label() {
      return tr("Conditional");
    },
  },
  {
    value: "blocked",
    get label() {
      return tr("Blocked");
    },
  },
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
  return [tr(s.kind), s.materials.join(", "), s.country, RISK_LABEL[s.risk].toLowerCase()]
    .filter(Boolean)
    .join(", ");
}

export function SuppliersPage() {
  const { can } = useReadySession();
  const rows = useRows("suppliers", { order: { column: "name" } });
  const [filter, setFilter] = React.useState("approved");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("suppliers.new", () => setCreating(true));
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
        title={tr("Suppliers")}
        description={tr("Approved suppliers, their certificates and how they perform.")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Add supplier")}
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
          { value: "approved", label: tr("Approved"), count: count("approved") },
          { value: "conditional", label: tr("Conditional"), count: count("conditional") },
          { value: "blocked", label: tr("Blocked"), count: count("blocked") },
          { value: "all", label: tr("All"), count: all.length },
        ]}
        placeholder={tr("Search suppliers")}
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
          title={tr("No suppliers here")}
          text={tr("Suppliers you add appear in this list with their approval status.")}
        />
      )}
      <NewSupplierSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function NewSupplierSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { insert } = useTable("suppliers");
  const navigate = useNavigate();
  const countries = useSuggestions(["suppliers", "country"]);
  const fields: FieldDef[] = [
    { name: "name", label: tr("Name"), type: "text", required: true, wide: true },
    { name: "kind", label: tr("Kind"), type: "select", options: KIND_OPTIONS, required: true },
    { name: "risk", label: tr("Risk"), type: "select", options: RISK_OPTIONS, required: true },
    {
      name: "materials",
      label: tr("Materials"),
      type: "text",
      placeholder: `${tr("e.g.")} Basil, Paprika`,
      hint: tr("Separate with commas."),
      wide: true,
    },
    { name: "country", label: tr("Country"), type: "text", suggestions: countries },
    { name: "contact_email", label: tr("Quality contact email"), type: "email" },
    { name: "specification_valid_until", label: tr("Specification valid until"), type: "date" },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Add supplier")}
      description={tr("New suppliers start as conditional until quality approves them.")}
      fields={fields}
      initial={{ kind: "Raw material", risk: "medium" }}
      submitLabel={tr("Add supplier")}
      upload={{
        form: "suppliers.new",
        table: "suppliers",
        profile: {
          ...AI_FORMS["suppliers.new"].profile,
          instructions:
            "name: the supplier's company name, not a brand or a person. materials: what they supply, separated by commas. " +
            "specification_valid_until: only when the document states how long the specification is valid.",
          // The risk is quality's judgement; a new supplier is always checked before saving.
          neverFill: ["risk"],
          autoSave: false,
        },
      }}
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
        return row;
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
  useOpenForDocument("suppliers.certificate", () => setSheet("cert"));
  const [creatingAction, setCreatingAction] = React.useState(false);
  const s = q.data;

  if (q.isLoading) return <PageLoading />;
  if (!s) return <NotFound what={tr("Supplier")} back={{ to: "/suppliers", label: tr("Suppliers") }} />;

  const category = scoreCategory(s.score);
  const related = (complaints.data ?? []).filter((c) => c.party === s.name);
  const certs = [...(s.certificates ?? [])].sort((a, b) => a.valid_until.localeCompare(b.valid_until));
  const canApprove = can("suppliers.approve");
  const close = (o: boolean) => !o && setSheet(null);

  return (
    <Page>
      <PageHeader
        back={{ to: "/suppliers", label: tr("Suppliers") }}
        title={s.name}
        actions={
          <div className="flex items-center gap-2">
            <StatusPill tone={SUPPLIER_STATUS[s.status].tone}>{SUPPLIER_STATUS[s.status].label}</StatusPill>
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
                  { label: tr("Kind"), value: tr(s.kind) },
                  { label: tr("Materials"), value: s.materials.join(", ") || "-" },
                  { label: tr("Country"), value: s.country ?? "-" },
                  { label: tr("Risk"), value: RISK_LABEL[s.risk] },
                  {
                    label: tr("Contact"),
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
                  { label: tr("Specification valid until"), value: formatDate(s.specification_valid_until) },
                  { label: tr("Last assessed"), value: formatDate(s.last_assessed_on) },
                  { label: tr("Next review"), value: formatDate(s.next_review_on) },
                  {
                    label: tr("Score"),
                    value:
                      s.score === null ? (
                        tr("Not assessed")
                      ) : (
                        <span className="num">
                          {tr("{score} of 40, category {category}", { score: s.score, category })}
                        </span>
                      ),
                  },
                ]}
              />
            </Section>

            <Section
              title={tr("Certificates")}
              aside={
                can("records.edit") ? (
                  <Button variant="ghost" size="sm" onClick={() => setSheet("cert")}>
                    <Plus />
                    {tr("Add certificate")}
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
                              ? tr("Expired on {date}", { date: formatDate(c.valid_until) })
                              : tr("Valid until {date}", { date: formatDate(c.valid_until) })}
                          </div>
                        </div>
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState
                  title={tr("No certificates on file")}
                  text={tr("Add the supplier's food safety certificate so goods in can check it.")}
                />
              )}
            </Section>

            <Section
              title={tr("Deliveries")}
              aside={deliveries.data?.length ? tr("{n} recorded", { n: deliveries.data.length }) : undefined}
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
                      meta={[tr("Batch {batch}", { batch: d.batch }), formatShortDate(d.received_on)].join(
                        ", ",
                      )}
                      status={DELIVERY_STATUS[d.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">{tr("No deliveries from this supplier yet.")}</p>
              )}
            </Section>

            <Section title={tr("Complaints")}>
              {related.length ? (
                <RecordList>
                  {related.map((c) => (
                    <RecordRow
                      key={c.id}
                      to="/complaints/$id"
                      params={{ id: c.id }}
                      reference={c.number}
                      title={c.product}
                      meta={[tr(c.category), formatShortDate(c.received_on)].join(", ")}
                      status={COMPLAINT_STATUS[c.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">{tr("No complaints about this supplier.")}</p>
              )}
            </Section>
          </>
        }
        side={
          <>
            <SideBlock title={tr("Assessment")}>
              <div className="flex flex-col gap-3">
                {s.score !== null ? (
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-[32px] leading-none">{category}</span>
                    <span className="num text-[14px] text-muted">
                      {tr("{score} of 40", { score: s.score })}
                    </span>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">{tr("Not assessed yet.")}</p>
                )}
                {s.next_review_on ? (
                  <p className={cn("text-[14px]", s.next_review_on < today() ? "text-bad" : "text-muted")}>
                    {s.next_review_on < today() ? tr("Review overdue since") : tr("Next review")}{" "}
                    {formatDate(s.next_review_on)}
                  </p>
                ) : null}
                {canApprove ? (
                  <div className="flex flex-col gap-2">
                    <Button variant="secondary" onClick={() => setSheet("assess")}>
                      {tr("Record assessment")}
                    </Button>
                    <Button variant="secondary" onClick={() => setSheet("status")}>
                      {tr("Change status")}
                    </Button>
                  </div>
                ) : null}
              </div>
            </SideBlock>
            <SideBlock title={tr("History")}>
              <AuditTrail table="suppliers" id={s.id} />
            </SideBlock>
          </>
        }
      />
      <AssessmentSheet supplier={s} open={sheet === "assess"} onOpenChange={close} />
      <StatusSheet supplier={s} open={sheet === "status"} onOpenChange={close} />
      <CertificateSheet supplier={s} open={sheet === "cert"} onOpenChange={close} />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{ source_type: "suppliers", source_id: s.id, source_label: s.name }}
      />
    </Page>
  );
}

const CRITERIA = [
  {
    key: "quality",
    get label() {
      return tr("Quality of deliveries");
    },
  },
  {
    key: "reliability",
    get label() {
      return tr("Reliability");
    },
  },
  {
    key: "documentation",
    get label() {
      return tr("Documentation up to date");
    },
  },
  {
    key: "communication",
    get label() {
      return tr("Communication");
    },
  },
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
      toast.success(tr("Assessment recorded, category {category}", { category: scoreCategory(total) }));
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Record assessment")}
      description={tr("Score {name} from 0 to 10 on each point.", { name: supplier.name })}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button disabled={!complete || !next || busy} onClick={submit}>
            {busy ? tr("Saving…") : tr("Save assessment")}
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
          <span className="text-[14px] text-muted">{tr("Total")}</span>
          <span className="text-[15px]">
            <span className="num font-medium">{total}</span>{" "}
            <span className="text-muted">{tr("of {max}", { max: 40 })}</span>
            {complete ? (
              <span className="ml-2 font-medium">
                {tr("Category")} {scoreCategory(total)}
              </span>
            ) : null}
          </span>
        </div>
        <p className="text-[13px] text-muted">
          {tr("Category A from 38, B from 34, C from 30, D below 30.")}
        </p>
        <Field label={tr("Next review")} htmlFor="sc-next" required>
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
      toast.success(
        tr("{name} is now {status}", {
          name: supplier.name,
          status: SUPPLIER_STATUS[status].label.toLowerCase(),
        }),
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
      title={tr("Change status")}
      description={tr("The reason is kept in the history of this supplier.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button
            variant={status === "blocked" ? "danger" : "primary"}
            disabled={!changed || !reason.trim() || busy}
            onClick={submit}
          >
            {busy ? tr("Saving…") : status === "blocked" ? tr("Block supplier") : tr("Save status")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2" role="radiogroup" aria-label={tr("Status")}>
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
              {o.value === supplier.status ? (
                <span className="text-[13px] text-muted">{tr("Current")}</span>
              ) : null}
            </button>
          ))}
        </div>
        <Field label={tr("Reason")} htmlFor="st-reason" required>
          <Textarea
            id="st-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={tr("e.g. Certificate renewed and audit report received")}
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
      label: tr("Scheme"),
      type: "text",
      required: true,
      placeholder: tr("e.g. BRCGS Food 9"),
      wide: true,
    },
    { name: "valid_until", label: tr("Valid until"), type: "date", required: true },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Add certificate")}
      fields={fields}
      submitLabel={tr("Add certificate")}
      upload={{
        form: "suppliers.certificate",
        table: "suppliers",
        profile: {
          ...AI_FORMS["suppliers.certificate"].profile,
          entity: `a certificate of supplier ${supplier.name}: scheme and valid-until date`,
          instructions:
            `If the certificate is clearly for another company than ${supplier.name}, set matches to false. ` +
            "scheme: the standard and its version, e.g. IFS Food 8, BRCGS Food 9, FSSC 22000 6. valid_until: the expiry date of the certificate.",
        },
      }}
      onSubmit={async (v) => {
        const cert: Certificate = { scheme: String(v.scheme).trim(), valid_until: String(v.valid_until) };
        await update.mutateAsync({
          id: supplier.id,
          patch: { certificates: [...(supplier.certificates ?? []), cert] },
        });
        toast.success(tr("{scheme} added", { scheme: cert.scheme }));
        return supplier;
      }}
    />
  );
}
