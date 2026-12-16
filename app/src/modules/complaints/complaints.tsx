import * as React from "react";
import { AI_FORMS } from "@/app/ai-forms";
import { useOpenForDocument } from "@/app/ai-forms";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { Complaint, Hold } from "@/domain/types";
import { ACTION_STATUS, COMPLAINT_STATUS, HOLD_STATUS } from "@/domain/status";
import { useListOptions, usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { dueLabel, formatDate, today } from "@/lib/format";
import { NewActionSheet } from "@/modules/actions/actions";
import {
  useBatchLookup,
  useBatchSuggestions,
  useLocationSuggestions,
  useProductSuggestions,
  useUnitSuggestions,
} from "@/app/smart";
import { useSuggestions } from "@/app/data";
import { tr } from "@/lib/i18n";

const KIND_OPTIONS: { value: Complaint["kind"]; label: string }[] = [
  {
    value: "customer",
    get label() {
      return tr("Customer");
    },
  },
  {
    value: "consumer",
    get label() {
      return tr("Consumer");
    },
  },
  {
    value: "supplier",
    get label() {
      return tr("Supplier");
    },
  },
  {
    value: "internal",
    get label() {
      return tr("Internal");
    },
  },
];
const kindLabel = (k: Complaint["kind"]) => KIND_OPTIONS.find((o) => o.value === k)?.label ?? k;

const groups: Record<string, (c: Complaint) => boolean> = {
  new: (c) => c.status === "new",
  investigating: (c) => c.status === "investigating" || c.status === "in_review",
  closed: (c) => c.status === "closed",
  all: () => true,
};

export function ComplaintsPage() {
  const { can } = useReadySession();
  const { nameOf } = usePeople();
  const rows = useRows("complaints", { order: { column: "received_on", ascending: false } });
  const [filter, setFilter] = React.useState("new");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("complaints.new", () => setCreating(true));
  const all = rows.data ?? [];

  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (c: Complaint) =>
        `${c.number} ${c.product} ${c.batch ?? ""} ${c.party ?? ""} ${c.category} ${nameOf(c.handler_id)}`,
      [nameOf],
    ),
  );

  return (
    <Page>
      <PageHeader
        title={tr("Complaints")}
        description={tr(
          "Complaints from customers, consumers, suppliers and your own team, investigated to a root cause.",
        )}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("New complaint")}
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
          { value: "new", label: tr("New"), count: all.filter(groups.new).length },
          {
            value: "investigating",
            label: tr("Investigating"),
            count: all.filter(groups.investigating).length,
          },
          { value: "closed", label: tr("Closed"), count: all.filter(groups.closed).length },
          { value: "all", label: tr("All"), count: all.length },
        ]}
        placeholder={tr("Search complaints")}
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((c) => (
            <RecordRow
              key={c.id}
              to="/complaints/$id"
              params={{ id: c.id }}
              reference={c.number}
              title={c.product}
              meta={[
                kindLabel(c.kind),
                tr(c.category),
                tr("Received {date}", { date: formatDate(c.received_on) }),
                c.food_safety ? tr("Food safety") : null,
              ]
                .filter(Boolean)
                .join(", ")}
              status={COMPLAINT_STATUS[c.status]}
              tone={c.food_safety && c.status !== "closed" ? "bad" : undefined}
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          title={tr("No complaints here")}
          text={tr("Complaints you register will appear in this list.")}
        />
      )}
      <NewComplaintSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function NewComplaintSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { options } = usePeople();
  const products = useProductSuggestions();
  const batches = useBatchSuggestions();
  const parties = useSuggestions(["complaints", "party"]);
  const lookup = useBatchLookup();
  const categories = useListOptions("complaint_category");
  const { insert } = useTable("complaints");
  const navigate = useNavigate();
  const fields: FieldDef[] = [
    { name: "received_on", label: tr("Received on"), type: "date", required: true },
    { name: "kind", label: tr("From"), type: "select", options: KIND_OPTIONS, required: true },
    { name: "category", label: tr("Category"), type: "select", options: categories, required: true },
    {
      name: "batch",
      label: tr("Batch"),
      type: "text",
      suggestions: batches,
      hint: tr("Fills in the product when the batch is known."),
    },
    { name: "product", label: tr("Product"), type: "text", required: true, suggestions: products },
    { name: "party", label: tr("Customer or supplier"), type: "text", suggestions: parties },
    { name: "description", label: tr("What was reported"), type: "textarea", required: true },
    { name: "handler_id", label: tr("Handler"), type: "select", options },
    {
      name: "food_safety",
      label: tr("Food safety related"),
      type: "switch",
      hint: tr("Requires a root cause before it can be closed."),
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("New complaint")}
      centered
      fields={fields}
      initial={{ received_on: today(), kind: "customer", food_safety: false }}
      derive={(v, changed) => {
        if (changed !== "batch") return null;
        const info = lookup(v.batch);
        return info && !v.product ? { product: info.item } : null;
      }}
      submitLabel={tr("Register complaint")}
      upload={{
        form: "complaints.new",
        table: "complaints",
        profile: {
          ...AI_FORMS["complaints.new"].profile,
          instructions:
            "received_on: the date the complaint was sent or received. description: what was reported, in the reporter's own words, shortened to the facts. " +
            "food_safety: true only when the report is about a hazard to health (foreign body, allergen, illness, spoilage, wrong date), otherwise false. " +
            "Choose a category only when it clearly fits.",
          neverFill: ["handler_id"],
          // A person judges every complaint before it is registered.
          autoSave: false,
        },
      }}
      onSubmit={async (v) => {
        const row = await insert.mutateAsync({ ...(v as Partial<Complaint>), status: "new" });
        toast.success(tr("{number} registered", { number: row.number }));
        void navigate({ to: "/complaints/$id", params: { id: row.id } });
        return row;
      }}
    />
  );
}

export function ComplaintDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const { nameOf, options } = usePeople();
  const q = useRow("complaints", id);
  const { update } = useTable("complaints");
  const holdsTable = useTable("holds");
  const actions = useRows("actions", { eq: { source_id: id } });
  const holds = useRows("holds", { eq: { source_id: id } });
  const [draft, setDraft] = React.useState({ root_cause: "", action_taken: "" });
  const [handler, setHandler] = React.useState("");
  const [note, setNote] = React.useState("");
  const [creatingAction, setCreatingAction] = React.useState(false);
  const [placingHold, setPlacingHold] = React.useState(false);
  const navigate = useNavigate();
  const c = q.data;

  React.useEffect(() => {
    if (c) {
      setDraft({ root_cause: c.root_cause ?? "", action_taken: c.action_taken ?? "" });
      setHandler(c.handler_id ?? "");
    }
  }, [c?.id, c?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <PageLoading />;
  if (!c) return <NotFound what={tr("Complaint")} back={{ to: "/complaints", label: tr("Complaints") }} />;

  const canEdit = can("records.edit");
  const editable = c.status === "investigating" && canEdit;
  const isHandler = c.handler_id === me.id;
  const isSubmitter = c.submitted_by === me.full_name;
  const canReview = c.status === "in_review" && can("actions.verify") && !isHandler && !isSubmitter;
  const missing: string[] = [];
  if (!draft.action_taken.trim()) missing.push(tr("the action taken"));
  if (c.food_safety && !draft.root_cause.trim()) missing.push(tr("the root cause"));

  const save = async (patch: Partial<Complaint>, message: string) => {
    await update.mutateAsync({ id: c.id, patch });
    toast.success(message);
  };

  const linkedActions = actions.data ?? [];
  const linkedHolds = holds.data ?? [];

  return (
    <Page>
      <PageHeader
        back={{ to: "/complaints", label: tr("Complaints") }}
        eyebrow={<span className="num">{c.number}</span>}
        title={c.product}
        actions={
          <StatusPill tone={COMPLAINT_STATUS[c.status].tone}>{COMPLAINT_STATUS[c.status].label}</StatusPill>
        }
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: tr("Received"), value: formatDate(c.received_on) },
                  { label: tr("Kind"), value: kindLabel(c.kind) },
                  { label: tr("Customer or supplier"), value: c.party ?? "-" },
                  { label: tr("Category"), value: tr(c.category) },
                  { label: tr("Batch"), value: c.batch ?? "-" },
                  { label: tr("Handler"), value: c.handler_id ? nameOf(c.handler_id) : tr("Not assigned") },
                  {
                    label: tr("Food safety"),
                    value: c.food_safety ? tr("Yes, root cause required") : tr("No"),
                  },
                  { label: tr("What was reported"), value: c.description, wide: true },
                ]}
              />
            </Section>

            {canEdit && c.status !== "closed" ? (
              <div className="mt-6 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setCreatingAction(true)}>
                  {tr("Create action")}
                </Button>
                <Button variant="secondary" onClick={() => setPlacingHold(true)}>
                  {tr("Place batch on hold")}
                </Button>
              </div>
            ) : null}

            <Section title={tr("Investigation")}>
              {c.status === "new" ? (
                <div className="flex flex-col gap-3">
                  <p className="text-[14px] text-muted">
                    {tr("Assign a handler to start the investigation.")}
                  </p>
                  {canEdit ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <Field label={tr("Handler")} htmlFor="handler" className="sm:w-64">
                        <NativeSelect
                          id="handler"
                          value={handler}
                          onChange={(e) => setHandler(e.target.value)}
                        >
                          <option value="">{tr("Choose…")}</option>
                          {options.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Button
                        disabled={!handler}
                        onClick={() =>
                          save({ handler_id: handler, status: "investigating" }, tr("Investigation started"))
                        }
                      >
                        {tr("Start investigation")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <Field label={c.food_safety ? tr("Root cause") : tr("Root cause (optional)")} htmlFor="rc">
                    <Textarea
                      id="rc"
                      disabled={!editable}
                      value={draft.root_cause}
                      onChange={(e) => setDraft({ ...draft, root_cause: e.target.value })}
                      placeholder={tr("Why did it happen? Ask why until you reach a cause you can remove.")}
                    />
                  </Field>
                  <Field label={tr("Action taken")} htmlFor="at">
                    <Textarea
                      id="at"
                      disabled={!editable}
                      value={draft.action_taken}
                      onChange={(e) => setDraft({ ...draft, action_taken: e.target.value })}
                      placeholder={tr("What you did for this complaint and for the customer.")}
                    />
                  </Field>
                  {editable ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="secondary" onClick={() => save(draft, tr("Progress saved"))}>
                        {tr("Save progress")}
                      </Button>
                      <Button
                        disabled={missing.length > 0}
                        onClick={() =>
                          save(
                            { ...draft, status: "in_review", submitted_by: me.full_name },
                            tr("Submitted for review"),
                          )
                        }
                      >
                        {tr("Submit for review")}
                      </Button>
                      {missing.length ? (
                        <span className="text-[13px] text-muted">
                          {tr("Add {fields} to submit.", { fields: missing.join(tr(" and ")) })}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </Section>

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
                <p className="text-[14px] text-muted">{tr("No actions linked to this complaint yet.")}</p>
              )}
            </Section>

            <Section title={tr("Holds")} aside={linkedHolds.length ? String(linkedHolds.length) : undefined}>
              {linkedHolds.length ? (
                <RecordList>
                  {linkedHolds.map((h) => (
                    <RecordRow
                      key={h.id}
                      to="/holds/$id"
                      params={{ id: h.id }}
                      reference={h.number}
                      title={h.item}
                      meta={[
                        tr("Batch {batch}", { batch: h.batch }),
                        h.quantity != null ? `${h.quantity} ${h.unit ?? ""}`.trim() : null,
                        h.location,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      status={HOLD_STATUS[h.status]}
                    />
                  ))}
                </RecordList>
              ) : (
                <p className="text-[14px] text-muted">{tr("No product on hold for this complaint.")}</p>
              )}
            </Section>
          </>
        }
        side={
          <>
            {c.status === "in_review" ? (
              <SideBlock title={tr("Review")}>
                {canReview ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">
                      {tr("Check the root cause and the action taken before closing.")}
                    </p>
                    <Textarea
                      placeholder={tr("Note (required when reopening)")}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <Button
                      onClick={() => save({ status: "closed" }, tr("{number} closed", { number: c.number }))}
                    >
                      {tr("Close complaint")}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!note.trim()}
                      onClick={async () => {
                        await save(
                          {
                            status: "investigating",
                            description: `${c.description}\n\n${tr("Reopened by {name}", { name: me.full_name })}: ${note.trim()}`,
                          },
                          tr("Reopened for the handler"),
                        );
                        setNote("");
                      }}
                    >
                      {tr("Reopen")}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">
                    {isHandler
                      ? tr("Someone other than the handler reviews this complaint.")
                      : tr("Waiting for review by quality.")}
                  </p>
                )}
              </SideBlock>
            ) : null}
            {c.status === "closed" ? (
              <SideBlock title={tr("Closed")}>
                <p className="text-[14px] text-muted">
                  {tr("This complaint is closed. The history shows who closed it and when.")}
                </p>
              </SideBlock>
            ) : null}
            <SideBlock title={tr("History")}>
              <AuditTrail table="complaints" id={c.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{
          source_type: "complaints",
          source_id: c.id,
          source_label: c.number,
          food_safety: c.food_safety,
        }}
      />
      <PlaceHoldSheet
        open={placingHold}
        onOpenChange={setPlacingHold}
        complaint={c}
        onPlace={async (patch) => {
          const row = await holdsTable.insert.mutateAsync(patch);
          toast.success(tr("{number} placed on hold", { number: row.number }), {
            action: {
              label: tr("Open hold"),
              onClick: () => void navigate({ to: "/holds/$id", params: { id: row.id } }),
            },
          });
        }}
      />
    </Page>
  );
}

function PlaceHoldSheet({
  open,
  onOpenChange,
  complaint,
  onPlace,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  complaint: Complaint;
  onPlace: (row: Partial<Hold>) => Promise<void>;
}) {
  const units = useUnitSuggestions();
  const locations = useLocationSuggestions();
  const fields: FieldDef[] = [
    { name: "item", label: tr("Product"), type: "text", required: true, wide: true },
    { name: "batch", label: tr("Batch"), type: "text", required: true },
    { name: "quantity", label: tr("Quantity"), type: "number" },
    { name: "unit", label: tr("Unit"), type: "text", suggestions: units },
    { name: "location", label: tr("Location"), type: "text", suggestions: locations },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Place batch on hold")}
      description={tr("The batch stays blocked until someone with the right permission decides on it.")}
      fields={fields}
      initial={{ item: complaint.product, batch: complaint.batch ?? "" }}
      submitLabel={tr("Place on hold")}
      onSubmit={async (v) => {
        await onPlace({
          ...(v as Partial<Hold>),
          item_kind: "finished",
          reason: tr("Customer complaint"),
          source_type: "complaints",
          source_id: complaint.id,
          source_label: complaint.number,
          status: "on_hold",
          created_by_agent: false,
        });
      }}
    />
  );
}
