import * as React from "react";
import { AI_FORMS } from "@/app/ai-forms";
import { useOpenForDocument } from "@/app/ai-forms";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { Hold, HoldStatus } from "@/domain/types";
import { ACTION_STATUS, HOLD_STATUS } from "@/domain/status";
import { useListOptions, usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock, SourceLink } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { dueLabel, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NewActionSheet } from "@/modules/actions/actions";
import {
  useBatchLookup,
  useBatchSuggestions,
  useLocationSuggestions,
  useMaterialSuggestions,
  useProductSuggestions,
  useUnitSuggestions,
} from "@/app/smart";
import { tr } from "@/lib/i18n";

const KIND_OPTIONS: { value: Hold["item_kind"]; label: string }[] = [
  {
    value: "finished",
    get label() {
      return tr("Finished product");
    },
  },
  {
    value: "raw_material",
    get label() {
      return tr("Raw material");
    },
  },
  {
    value: "packaging",
    get label() {
      return tr("Packaging");
    },
  },
  {
    value: "other",
    get label() {
      return tr("Other");
    },
  },
];
const kindLabel = (k: Hold["item_kind"]) => KIND_OPTIONS.find((o) => o.value === k)?.label ?? k;

const groups: Record<string, (h: Hold) => boolean> = {
  open: (h) => h.status === "on_hold" || h.status === "under_review",
  decided: (h) => h.status === "released" || h.status === "rejected" || h.status === "destroyed",
  all: () => true,
};

const quantityLabel = (h: Hold) =>
  h.quantity != null ? `${h.quantity.toLocaleString("en-GB")} ${h.unit ?? ""}`.trim() : null;

/** Whole days between placing on hold and the decision (or today). */
function daysOnHold(h: Hold) {
  const end = h.decided_at ? Date.parse(h.decided_at) : Date.now();
  return Math.max(0, Math.floor((end - Date.parse(h.created_at)) / 86_400_000));
}

export function HoldsPage() {
  const { can } = useReadySession();
  const rows = useRows("holds", { order: { column: "created_at", ascending: false } });
  const [filter, setFilter] = React.useState("open");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("holds.new", () => setCreating(true));
  const all = rows.data ?? [];

  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (h: Hold) => `${h.number} ${h.item} ${h.batch} ${h.location ?? ""} ${h.reason} ${h.source_label ?? ""}`,
      [],
    ),
  );

  return (
    <Page>
      <PageHeader
        title={tr("Holds")}
        description={tr("Product that may not leave the site until a person has decided on it.")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("Place product on hold")}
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
          { value: "open", label: tr("On hold"), count: all.filter(groups.open).length },
          { value: "decided", label: tr("Decided"), count: all.filter(groups.decided).length },
          { value: "all", label: tr("All"), count: all.length },
        ]}
        placeholder={tr("Search holds")}
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((h) => (
            <RecordRow
              key={h.id}
              to="/holds/$id"
              params={{ id: h.id }}
              reference={h.number}
              title={h.item}
              meta={[tr("Batch {batch}", { batch: h.batch }), quantityLabel(h), h.location, tr(h.reason)]
                .filter(Boolean)
                .join(", ")}
              status={HOLD_STATUS[h.status]}
              tone={h.status === "on_hold" ? "bad" : undefined}
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          title={tr("Nothing on hold")}
          text={tr("Product you or the quality agent place on hold will appear in this list.")}
        />
      )}
      <NewHoldSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function NewHoldSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const reasons = useListOptions("hold_reason");
  const { insert } = useTable("holds");
  const navigate = useNavigate();
  const products = useProductSuggestions();
  const materials = useMaterialSuggestions();
  const batches = useBatchSuggestions();
  const units = useUnitSuggestions();
  const locations = useLocationSuggestions();
  const lookup = useBatchLookup();
  const fields: FieldDef[] = [
    {
      name: "batch",
      label: tr("Batch"),
      type: "text",
      required: true,
      suggestions: batches,
      hint: tr("Fills in the product when the batch is known."),
    },
    { name: "item_kind", label: tr("Kind"), type: "select", options: KIND_OPTIONS, required: true },
    {
      name: "item",
      label: tr("Product or material"),
      type: "text",
      required: true,
      wide: true,
      suggestions: [...new Set([...products, ...materials])],
    },
    { name: "quantity", label: tr("Quantity"), type: "number" },
    { name: "unit", label: tr("Unit"), type: "text", suggestions: units },
    {
      name: "location",
      label: tr("Location"),
      type: "text",
      placeholder: tr("e.g. Cold store 1, lane 4"),
      suggestions: locations,
    },
    { name: "reason", label: tr("Reason"), type: "select", options: reasons, required: true },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Place product on hold")}
      description={tr("The product stays blocked until someone with the right permission decides on it.")}
      fields={fields}
      initial={{ item_kind: "finished" }}
      derive={(v, changed) => {
        if (changed !== "batch") return null;
        const info = lookup(v.batch);
        if (!info) return null;
        return {
          ...(v.item ? {} : { item: info.item }),
          item_kind: info.kind,
          ...(v.quantity == null && info.quantity != null ? { quantity: info.quantity } : {}),
          ...(!v.unit && info.unit ? { unit: info.unit } : {}),
        };
      }}
      submitLabel={tr("Place on hold")}
      upload={{
        form: "holds.new",
        table: "holds",
        profile: {
          ...AI_FORMS["holds.new"].profile,
          instructions:
            "item_kind: finished for a finished product, otherwise the kind of material. location: where the goods are stored. Choose a reason only when it clearly fits.",
          // Placing goods on hold is a decision for a person.
          autoSave: false,
        },
      }}
      onSubmit={async (v) => {
        const row = await insert.mutateAsync({
          ...(v as Partial<Hold>),
          status: "on_hold",
          created_by_agent: false,
        });
        toast.success(tr("{number} placed on hold", { number: row.number }));
        void navigate({ to: "/holds/$id", params: { id: row.id } });
        return row;
      }}
    />
  );
}

type Decision = Extract<HoldStatus, "released" | "rejected" | "destroyed">;
const DECISIONS: { value: Decision; label: string; text: string }[] = [
  {
    value: "released",
    get label() {
      return tr("Release");
    },
    get text() {
      return tr("The product is safe and may be used or shipped.");
    },
  },
  {
    value: "rejected",
    get label() {
      return tr("Reject");
    },
    get text() {
      return tr("The product may not be used as intended, for example return to supplier.");
    },
  },
  {
    value: "destroyed",
    get label() {
      return tr("Destroy");
    },
    get text() {
      return tr("The product is disposed of and may not be used.");
    },
  },
];

export function HoldDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const q = useRow("holds", id);
  const { update } = useTable("holds");
  const actions = useRows("actions", { eq: { source_id: id } });
  const [decision, setDecision] = React.useState<Decision | null>(null);
  const [note, setNote] = React.useState("");
  const [creatingAction, setCreatingAction] = React.useState(false);
  const h = q.data;

  if (q.isLoading) return <PageLoading />;
  if (!h) return <NotFound what={tr("Hold")} back={{ to: "/holds", label: tr("Holds") }} />;

  const open = h.status === "on_hold" || h.status === "under_review";
  const canDecide = open && can("holds.decide");
  const days = daysOnHold(h);
  const linkedActions = actions.data ?? [];

  const save = async (patch: Partial<Hold>, message: string) => {
    await update.mutateAsync({ id: h.id, patch });
    toast.success(message);
  };

  return (
    <Page>
      <PageHeader
        back={{ to: "/holds", label: tr("Holds") }}
        eyebrow={<span className="num">{h.number}</span>}
        title={h.item}
        actions={<StatusPill tone={HOLD_STATUS[h.status].tone}>{HOLD_STATUS[h.status].label}</StatusPill>}
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: tr("Batch"), value: h.batch },
                  { label: tr("Kind"), value: kindLabel(h.item_kind) },
                  { label: tr("Quantity"), value: quantityLabel(h) ?? "-" },
                  { label: tr("Location"), value: h.location ?? "-" },
                  { label: tr("Reason"), value: tr(h.reason) },
                  {
                    label: tr("Comes from"),
                    value: <SourceLink type={h.source_type} id={h.source_id} label={h.source_label} />,
                  },
                  { label: tr("Placed on hold"), value: formatDate(h.created_at.slice(0, 10)) },
                  {
                    label: open ? tr("Days on hold") : tr("Days on hold before decision"),
                    value: `${days} ${days === 1 ? "day" : "days"}`,
                  },
                  ...(h.created_by_agent
                    ? [{ label: tr("Origin"), value: tr("Placed by the quality agent"), wide: true }]
                    : []),
                ]}
              />
            </Section>

            {can("records.edit") && open ? (
              <div className="mt-6 flex flex-wrap gap-2">
                {h.status === "on_hold" ? (
                  <Button onClick={() => save({ status: "under_review" }, tr("Review started"))}>
                    {tr("Start review")}
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={() => setCreatingAction(true)}>
                  {tr("Create action")}
                </Button>
              </div>
            ) : null}

            <Section
              title={tr("Actions")}
              aside={linkedActions.length ? String(linkedActions.length) : undefined}
            >
              {linkedActions.length ? (
                <RecordList>
                  {linkedActions.map((a) => (
                    <RecordRow
                      key={a.id}
                      to="/actions/$id"
                      params={{ id: a.id }}
                      reference={a.number}
                      title={a.title}
                      meta={[
                        nameOf(a.owner_id),
                        a.status === "closed" ? tr("Done") : dueLabel(a.due_date),
                      ].join(", ")}
                      status={ACTION_STATUS[a.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">{tr("No actions linked to this hold yet.")}</p>
              )}
            </Section>
          </>
        }
        side={
          <>
            {open ? (
              <SideBlock title={tr("Decision")}>
                {canDecide ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">
                      {tr(
                        "Releasing product is always a decision by a person. The quality agent can place product on hold, but never releases it.",
                      )}
                    </p>
                    <div role="radiogroup" aria-label={tr("Decision")} className="flex flex-col gap-2">
                      {DECISIONS.map((d) => (
                        <button
                          key={d.value}
                          type="button"
                          role="radio"
                          aria-checked={decision === d.value}
                          onClick={() => setDecision(d.value)}
                          className={cn(
                            "min-h-10 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-left transition-colors",
                            decision === d.value
                              ? "border-primary bg-primary-tint"
                              : "border-line-strong bg-surface hover:bg-background",
                          )}
                        >
                          <span className="block text-[14px] font-medium">{d.label}</span>
                          <span className="block text-[13px] text-muted">{d.text}</span>
                        </button>
                      ))}
                    </div>
                    <Field label={tr("Decision note")} htmlFor="dn" required>
                      <Textarea
                        id="dn"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={tr("What you checked and why this decision is right.")}
                      />
                    </Field>
                    <Button
                      variant={decision === "released" || !decision ? "primary" : "danger"}
                      disabled={!decision || !note.trim()}
                      onClick={() => {
                        if (!decision) return;
                        void save(
                          {
                            status: decision,
                            decision_note: note.trim(),
                            decided_by: me.full_name,
                            decided_at: new Date().toISOString(),
                          },
                          `${h.number} ${HOLD_STATUS[decision].label.toLowerCase()}`,
                        ).then(() => {
                          setDecision(null);
                          setNote("");
                        });
                      }}
                    >
                      {decision
                        ? tr("{decision} product", {
                            decision: DECISIONS.find((d) => d.value === decision)!.label,
                          })
                        : tr("Choose a decision")}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">
                    {tr(
                      "A person with permission to decide on held product releases, rejects or destroys it. The quality agent never releases product.",
                    )}
                  </p>
                )}
              </SideBlock>
            ) : (
              <SideBlock title={tr("Decision")}>
                <p className="text-[14px]">
                  {tr("{status} by {name}", {
                    status: HOLD_STATUS[h.status].label,
                    name: h.decided_by ?? "-",
                  })}
                  <br />
                  <span className="text-muted">{formatDateTime(h.decided_at)}</span>
                </p>
                {h.decision_note ? (
                  <p className="mt-3 whitespace-pre-line text-[14px]">{h.decision_note}</p>
                ) : null}
              </SideBlock>
            )}
            <SideBlock title={tr("History")}>
              <AuditTrail table="holds" id={h.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{ source_type: "holds", source_id: h.id, source_label: h.number }}
      />
    </Page>
  );
}
