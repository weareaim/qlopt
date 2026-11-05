import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { Action } from "@/domain/types";
import { ACTION_STATUS } from "@/domain/status";
import { usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock, SourceLink } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { dueLabel, formatDate, formatDateTime, today } from "@/lib/format";

const SOURCE_OPTIONS = [
  { value: "complaints", label: "Complaint" },
  { value: "holds", label: "Hold" },
  { value: "lab_results", label: "Lab result" },
  { value: "audit", label: "Audit or inspection" },
  { value: "management", label: "Management review" },
  { value: "other", label: "Other" },
];

const isOverdue = (a: Action) =>
  (a.status === "open" || a.status === "draft") && !!a.due_date && a.due_date < today();

export function ActionsPage() {
  const { can } = useReadySession();
  const { nameOf } = usePeople();
  const rows = useRows("actions", { order: { column: "created_at", ascending: false } });
  const [filter, setFilter] = React.useState("open");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const all = rows.data ?? [];

  const groups: Record<string, (a: Action) => boolean> = {
    open: (a) => a.status === "open" || a.status === "draft",
    overdue: isOverdue,
    in_review: (a) => a.status === "in_review",
    closed: (a) => a.status === "closed",
    all: () => true,
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (a: Action) => `${a.number} ${a.title} ${a.source_label ?? ""} ${nameOf(a.owner_id)}`,
      [nameOf],
    ),
  );

  return (
    <Page>
      <PageHeader
        title="Actions"
        description="Corrective and preventive actions, each traceable to where it came from."
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              New action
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
          { value: "open", label: "Open", count: all.filter(groups.open).length },
          { value: "overdue", label: "Overdue", count: all.filter(groups.overdue).length },
          { value: "in_review", label: "To verify", count: all.filter(groups.in_review).length },
          { value: "closed", label: "Closed" },
          { value: "all", label: "All" },
        ]}
        placeholder="Search actions"
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <RecordList>
          {filtered.map((a) => (
            <RecordRow
              key={a.id}
              to="/actions/$id"
              params={{ id: a.id }}
              reference={a.number}
              title={a.title}
              meta={[
                nameOf(a.owner_id),
                a.status === "closed"
                  ? `Closed ${formatDate(a.closed_at?.slice(0, 10))}`
                  : a.status === "in_review"
                    ? "Awaiting verification"
                    : dueLabel(a.due_date),
                a.source_label,
              ]
                .filter(Boolean)
                .join(", ")}
              status={ACTION_STATUS[a.status]}
              tone={isOverdue(a) ? "bad" : undefined}
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          title="No actions here"
          text="Actions you create, or that the quality agent prepares, will appear in this list."
        />
      )}
      <NewActionSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

export function NewActionSheet({
  open,
  onOpenChange,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Partial<Action>;
}) {
  const { options } = usePeople();
  const { insert } = useTable("actions");
  const navigate = useNavigate();
  const fields: FieldDef[] = [
    { name: "title", label: "What needs to happen", type: "text", required: true, wide: true },
    { name: "description", label: "Background", type: "textarea" },
    { name: "source_type", label: "Comes from", type: "select", options: SOURCE_OPTIONS },
    { name: "source_label", label: "Reference", type: "text", placeholder: "e.g. CMP-2026-004" },
    { name: "owner_id", label: "Owner", type: "select", options, required: true },
    { name: "due_date", label: "Due date", type: "date", required: true },
    {
      name: "food_safety",
      label: "Food safety related",
      type: "switch",
      hint: "Requires a root cause before it can be closed.",
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="New action"
      fields={fields}
      initial={{ food_safety: false, ...initial }}
      submitLabel="Create action"
      onSubmit={async (v) => {
        const row = await insert.mutateAsync({
          ...(v as Partial<Action>),
          status: "open",
          created_by_agent: false,
        });
        toast.success(`${row.number} created`);
        void navigate({ to: "/actions/$id", params: { id: row.id } });
      }}
    />
  );
}

export function ActionDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const q = useRow("actions", id);
  const { update } = useTable("actions");
  const [draft, setDraft] = React.useState({ root_cause: "", action_taken: "", preventive_action: "" });
  const [note, setNote] = React.useState("");
  const a = q.data;

  React.useEffect(() => {
    if (a)
      setDraft({
        root_cause: a.root_cause ?? "",
        action_taken: a.action_taken ?? "",
        preventive_action: a.preventive_action ?? "",
      });
  }, [a?.id, a?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Loading />;
  if (!a) return <NotFound what="Action" back={{ to: "/actions", label: "Actions" }} />;

  const editable = (a.status === "open" || a.status === "draft") && can("records.edit");
  const missing: string[] = [];
  if (!draft.action_taken.trim()) missing.push("the action taken");
  if (a.food_safety && !draft.root_cause.trim()) missing.push("the root cause");
  const isOwner = a.owner_id === me.id;
  const isSubmitter = a.submitted_by === me.full_name;
  const canVerify = a.status === "in_review" && can("actions.verify") && !isOwner && !isSubmitter;

  const save = async (patch: Partial<Action>, message: string) => {
    await update.mutateAsync({ id: a.id, patch });
    toast.success(message);
  };

  return (
    <Page>
      <PageHeader
        back={{ to: "/actions", label: "Actions" }}
        eyebrow={<span className="num">{a.number}</span>}
        title={a.title}
        actions={<StatusPill tone={ACTION_STATUS[a.status].tone}>{ACTION_STATUS[a.status].label}</StatusPill>}
      />
      <DetailLayout
        main={
          <>
            <Section>
              <Facts
                items={[
                  { label: "Owner", value: nameOf(a.owner_id) },
                  {
                    label: "Due",
                    value: a.due_date
                      ? `${formatDate(a.due_date)} (${dueLabel(a.due_date).toLowerCase()})`
                      : "-",
                  },
                  {
                    label: "Comes from",
                    value: <SourceLink type={a.source_type} id={a.source_id} label={a.source_label} />,
                  },
                  { label: "Food safety", value: a.food_safety ? "Yes, root cause required" : "No" },
                  ...(a.description ? [{ label: "Background", value: a.description, wide: true }] : []),
                  ...(a.created_by_agent
                    ? [{ label: "Origin", value: "Prepared by the quality agent", wide: true }]
                    : []),
                ]}
              />
            </Section>
            <Section title="Investigation and follow-up">
              <div className="flex flex-col gap-4">
                <Field label={a.food_safety ? "Root cause" : "Root cause (optional)"} htmlFor="rc">
                  <Textarea
                    id="rc"
                    disabled={!editable}
                    value={draft.root_cause}
                    onChange={(e) => setDraft({ ...draft, root_cause: e.target.value })}
                    placeholder="Why did it happen? Ask why until you reach a cause you can remove."
                  />
                </Field>
                <Field label="Action taken" htmlFor="at">
                  <Textarea
                    id="at"
                    disabled={!editable}
                    value={draft.action_taken}
                    onChange={(e) => setDraft({ ...draft, action_taken: e.target.value })}
                  />
                </Field>
                <Field
                  label="Preventive action"
                  htmlFor="pa"
                  hint="What stops it from happening again elsewhere."
                >
                  <Textarea
                    id="pa"
                    disabled={!editable}
                    value={draft.preventive_action}
                    onChange={(e) => setDraft({ ...draft, preventive_action: e.target.value })}
                  />
                </Field>
                {editable ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" onClick={() => save(draft, "Progress saved")}>
                      Save progress
                    </Button>
                    <Button
                      disabled={missing.length > 0}
                      onClick={() =>
                        save(
                          { ...draft, status: "in_review", submitted_by: me.full_name },
                          "Submitted for verification",
                        )
                      }
                    >
                      Submit for verification
                    </Button>
                    {missing.length ? (
                      <span className="text-[13px] text-muted">Add {missing.join(" and ")} to submit.</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </Section>
          </>
        }
        side={
          <>
            {a.status === "in_review" ? (
              <SideBlock title="Verification">
                {canVerify ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">Check that the action was carried out and is effective.</p>
                    <Textarea
                      placeholder="Note (required when sending back)"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <Button
                      onClick={() =>
                        save(
                          {
                            status: "closed",
                            verified_by: me.full_name,
                            closed_at: new Date().toISOString(),
                          },
                          `${a.number} verified and closed`,
                        )
                      }
                    >
                      Verify and close
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!note.trim()}
                      onClick={() =>
                        save(
                          {
                            status: "open",
                            description: `${a.description ? a.description + "\n\n" : ""}Sent back by ${me.full_name}: ${note.trim()}`,
                          },
                          "Sent back to the owner",
                        )
                      }
                    >
                      Send back
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">
                    {isOwner || isSubmitter
                      ? "Someone other than the owner and the person who submitted it verifies this action."
                      : "Waiting for verification by quality."}
                  </p>
                )}
              </SideBlock>
            ) : null}
            {a.status === "closed" ? (
              <SideBlock title="Closed">
                <p className="text-[14px]">
                  Verified by {a.verified_by ?? "-"}
                  <br />
                  <span className="text-muted">{formatDateTime(a.closed_at)}</span>
                </p>
              </SideBlock>
            ) : null}
            <SideBlock title="History">
              <AuditTrail table="actions" id={a.id} />
            </SideBlock>
          </>
        }
      />
    </Page>
  );
}
