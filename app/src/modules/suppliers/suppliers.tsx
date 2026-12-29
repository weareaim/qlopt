import * as React from "react";
import { AI_FORMS } from "@/app/ai-forms";
import { useOpenForDocument } from "@/app/ai-forms";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import type { Supplier, SupplierStatus, SupplierType } from "@/domain/types";
import { COMPLAINT_STATUS, SUPPLIER_STATUS } from "@/domain/status";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { NativeSelect } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusDot, StatusPill } from "@/components/ui/status";
import { formatDate, formatShortDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DELIVERY_STATUS, RISK_LABEL, scoreCategory } from "./rules";
import { PortalContacts } from "./portal-contacts";
import {
  DOC_STATE,
  DossierSideBlock,
  EXCEPTION_REASONS,
  SupplierDossier,
  dossierOf,
  supplierTypeNames,
  supplierTypeOptions,
  useDossierData,
} from "./dossier";
import { keepArticleType } from "@/domain/supplier-dossier";
import { kindForTypes } from "@/domain/templates/suppliers";
import { isDemoMode } from "@/lib/mode";
import { useQueryClient } from "@tanstack/react-query";
import { countryLabel } from "@/domain/countries";
import { NewActionSheet } from "@/modules/actions/actions";
import { getLocale, tr, trn } from "@/lib/i18n";

function SupplierTypeNames({ keys }: { keys: string[] }) {
  const types = useRows("supplier_types", { order: { column: "sort" } }).data ?? [];
  return (
    <>
      {supplierTypeNames(keys, types).map((name) => (
        <span key={name} className="block">
          {name}
        </span>
      ))}
    </>
  );
}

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

function supplierMeta(s: Supplier, types: SupplierType[]) {
  return [
    supplierTypeNames(s.supplier_types ?? [], types).join(" · ") || tr(s.kind),
    s.materials.join(", "),
    countryLabel(s.country, getLocale()),
    RISK_LABEL[s.risk].toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
}

export function SuppliersPage() {
  const { can } = useReadySession();
  const rows = useRows("suppliers", { order: { column: "name" } });
  const [filter, setFilter] = React.useState("approved");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const dossierData = useDossierData();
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
        description={tr("Approved suppliers, their documents and how they perform.")}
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
            const dossier = dossierOf(s, dossierData);
            const worst = dossier.tasks.find((t) => t.state !== "expiring") ?? dossier.tasks[0];
            const noType = dossier.articleSlots.filter((a) => a.needsType).length;
            const hint = worst
              ? {
                  text: trn(
                    dossier.tasks.length,
                    "{n} document to do: {first}",
                    "{n} documents to do, first: {first}",
                    {
                      first: `${tr(worst.type.name)} (${DOC_STATE[worst.state].label().toLowerCase()})`,
                    },
                  ),
                  tone: DOC_STATE[worst.state].tone,
                }
              : noType
                ? {
                    text: trn(noType, "{n} article without a type", "{n} articles without a type"),
                    tone: "bad" as const,
                  }
                : dossier.toReview.length
                  ? {
                      text: trn(dossier.toReview.length, "{n} document to review", "{n} documents to review"),
                      tone: "primary" as const,
                    }
                  : null;
            return (
              <RecordRow
                key={s.id}
                to="/suppliers/$id"
                params={{ id: s.id }}
                title={s.name}
                meta={
                  <>
                    {supplierMeta(s, dossierData.supplierTypes)}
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

/** The supplier's own details, the same for adding and for editing. */
function useSupplierFields(editing: boolean, current: string[] = []): FieldDef[] {
  const { supplierTypes } = useDossierData();
  return [
    { name: "name", label: tr("Company name"), type: "text", required: true, wide: true },
    {
      name: "supplier_types",
      label: tr("Supplier types"),
      type: "multiselect",
      options: supplierTypeOptions(supplierTypes, current),
      required: true,
      hint: tr("Choose every type that applies. Together they decide which documents we ask for."),
      wide: true,
    },
    {
      name: "risk",
      label: tr("Risk"),
      type: "select",
      options: RISK_OPTIONS,
      required: true,
      hint: tr("Your own estimate. A higher risk calls for more checks."),
    },
    { name: "country", label: tr("Country"), type: "country" },
    {
      name: "materials",
      label: tr("What they supply"),
      type: "text",
      placeholder: `${tr("e.g.")} ${tr("Basil, paprika")}`,
      hint: tr("Separate with commas."),
      wide: true,
    },
    {
      name: "contact_email",
      label: tr("Quality contact email"),
      type: "email",
      required: true,
      placeholder: tr("name@company.com"),
      hint: tr("We send questions, invitations to the portal and reminders here."),
      wide: true,
    },
    {
      name: "external_ref",
      label: tr("Supplier number in your ERP"),
      type: "text",
      hint: tr("Optional. Links deliveries and exports to your own system."),
    },
    ...(editing
      ? ([
          {
            name: "inactive",
            label: tr("No longer a supplier"),
            type: "switch",
            hint: tr("Hidden from new deliveries and reminders. The history stays."),
          },
        ] as FieldDef[])
      : []),
  ];
}

const splitMaterials = (v: unknown) =>
  String(v ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

function NewSupplierSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { insert } = useTable("suppliers");
  const navigate = useNavigate();
  const { supplierTypes } = useDossierData();
  const fields = useSupplierFields(false);
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Add supplier")}
      description={tr(
        "A new supplier starts as conditional. Quality approves it once the documents are in order.",
      )}
      fields={fields}
      initial={{ supplier_types: ["raw_material"], risk: "medium", country: "Nederland" }}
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
        const row = await insert.mutateAsync({
          ...(v as Partial<Supplier>),
          // The earlier "kind" stays filled for reports: the type's kind of goods or service.
          kind: kindForTypes(v.supplier_types as string[], supplierTypes) ?? "Raw material",
          materials: splitMaterials(v.materials),
          status: "conditional",
          certificates: [],
          score: null,
          last_assessed_on: null,
          next_review_on: null,
        });
        toast.success(tr("{name} added", { name: row.name }));
        void navigate({ to: "/suppliers/$id", params: { id: row.id } });
        return row;
      }}
    />
  );
}

function EditSupplierSheet({
  supplier,
  open,
  onOpenChange,
}: {
  supplier: Supplier;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { update } = useTable("suppliers");
  const { update: updateArticle } = useTable("supplier_articles");
  const queryClient = useQueryClient();
  const { supplierTypes, articles } = useDossierData();
  const fields = useSupplierFields(true, supplier.supplier_types);
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Edit supplier details")}
      description={tr("Status and assessment change elsewhere on this page.")}
      fields={fields}
      initial={{
        name: supplier.name,
        supplier_types: supplier.supplier_types ?? [],
        risk: supplier.risk,
        country: supplier.country,
        materials: supplier.materials.join(", "),
        contact_email: supplier.contact_email,
        external_ref: supplier.external_ref ?? null,
        inactive: Boolean(supplier.inactive),
      }}
      submitLabel={tr("Save changes")}
      onSubmit={async (v) => {
        const types = v.supplier_types as string[];
        await update.mutateAsync({
          id: supplier.id,
          patch: {
            name: String(v.name),
            supplier_types: types,
            kind: kindForTypes(types, supplierTypes) ?? supplier.kind,
            risk: v.risk as Supplier["risk"],
            country: (v.country as string) ?? null,
            materials: splitMaterials(v.materials),
            contact_email: (v.contact_email as string) ?? null,
            external_ref: (v.external_ref as string) ?? null,
            inactive: Boolean(v.inactive),
          },
        });
        // The database keeps the articles with their type (supplier_types_changed); demo mode has no database.
        const keep = isDemoMode()
          ? keepArticleType(supplier.supplier_types ?? [], types, supplierTypes)
          : null;
        if (keep)
          for (const a of articles)
            if (a.supplier_id === supplier.id && !types.includes(a.supplier_type ?? ""))
              await updateArticle.mutateAsync({ id: a.id, patch: { supplier_type: keep } });
        // Articles changed along with the supplier.
        void queryClient.invalidateQueries();
        toast.success(tr("Changes saved"));
      }}
    />
  );
}

export function SupplierDetailPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const navigate = useNavigate();
  const q = useRow("suppliers", id);
  const deliveries = useRows("deliveries", {
    eq: { supplier_id: id },
    order: { column: "received_on", ascending: false },
  });
  const complaints = useRows("complaints", { order: { column: "received_on", ascending: false } });
  // A certificate from the generic upload opens the certificate document in the dossier (SupplierDossier).
  const [sheet, setSheet] = React.useState<null | "assess" | "status" | "edit">(null);
  const [creatingAction, setCreatingAction] = React.useState(false);
  const s = q.data;

  if (q.isLoading) return <PageLoading />;
  if (!s) return <NotFound what={tr("Supplier")} back={{ to: "/suppliers", label: tr("Suppliers") }} />;

  const category = scoreCategory(s.score);
  const related = (complaints.data ?? []).filter((c) => c.party === s.name);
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
            {s.supplier_types?.length ? (
              <Button
                variant="quiet"
                onClick={() => void navigate({ to: "/suppliers/$id/preview", params: { id } })}
              >
                {tr("View as supplier")}
              </Button>
            ) : null}
            {can("records.edit") ? (
              <Button variant="secondary" onClick={() => setSheet("edit")}>
                {tr("Edit details")}
              </Button>
            ) : null}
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
                    label: tr("Supplier types"),
                    value: s.supplier_types?.length ? (
                      <SupplierTypeNames keys={s.supplier_types} />
                    ) : (
                      tr(s.kind)
                    ),
                  },
                  { label: tr("Supplier number in your ERP"), value: s.external_ref ?? "-" },
                  { label: tr("What they supply"), value: s.materials.join(", ") || "-" },
                  { label: tr("Country"), value: countryLabel(s.country, getLocale()) || "-" },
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

            <SupplierDossier supplier={s} />

            <PortalContacts supplier={s} />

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
            <DossierSideBlock supplier={s} />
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
      <EditSupplierSheet supplier={s} open={sheet === "edit"} onOpenChange={close} />
      <AssessmentSheet supplier={s} open={sheet === "assess"} onOpenChange={close} />
      <StatusSheet supplier={s} open={sheet === "status"} onOpenChange={close} />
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
  const [exception, setException] = React.useState<Supplier["exception_reason"]>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setStatus(supplier.status);
      setReason("");
      setException(supplier.exception_reason ?? null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed =
    status !== supplier.status ||
    (status === "conditional" && exception !== (supplier.exception_reason ?? null));
  const submit = async () => {
    setBusy(true);
    try {
      // Allowed provisionally (conditional) needs a reason; another status clears it.
      const ex = status === "conditional" ? exception : null;
      const patch: SupplierPatch = {
        status,
        status_note: reason.trim(),
        exception_reason: ex,
        exception_note: ex ? reason.trim() : null,
      };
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
        {status === "conditional" ? (
          <Field
            label={tr("Allowed provisionally because")}
            htmlFor="st-exception"
            hint={tr("Without a reason this supplier may not deliver until it is approved.")}
          >
            <NativeSelect
              id="st-exception"
              value={exception ?? ""}
              onChange={(e) => setException((e.target.value || null) as Supplier["exception_reason"])}
            >
              <option value="">{tr("Not allowed to deliver yet")}</option>
              {Object.entries(EXCEPTION_REASONS).map(([k, f]) => (
                <option key={k} value={k}>
                  {f()}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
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
