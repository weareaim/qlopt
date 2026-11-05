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
import { inDays } from "@/app/smart";
import { tr } from "@/lib/i18n";

const SOURCE_OPTIONS = [
  {
    value: "complaints",
    get label() {
      return tr("Complaint");
    },
  },
  {
    value: "holds",
    get label() {
      return tr("Hold");
    },
  },
  {
    value: "lab_results",
    get label() {
      return tr("Lab result");
    },
  },
  {
    value: "audit",
    get label() {
      return tr("Audit or inspection");
    },
  },
  {
    value: "management",
    get label() {
      return tr("Management review");
    },
  },
  {
    value: "other",
    get label() {
      return tr("Other");
    },
  },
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
        title={tr("Actions")}
        description={tr("Corrective and preventive actions, each traceable to where it came from.")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("New action")}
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
          { value: "open", label: tr("Open"), count: all.filter(groups.open).length },
          { value: "overdue", label: tr("Overdue"), count: all.filter(groups.overdue).length },
          { value: "in_review", label: tr("To verify"), count: all.filter(groups.in_review).length },
          { value: "closed", label: tr("Closed") },
          { value: "all", label: tr("All") },
        ]}
        placeholder={tr("Search actions")}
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
                  ? tr("Closed {date}", { date: formatDate(a.closed_at?.slice(0, 10)) })
                  : a.status === "in_review"
                    ? tr("Awaiting verification")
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
          title={tr("No actions here")}
          text={tr("Actions you create, or that the quality agent prepares, will appear in this list.")}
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
  const { me } = useReadySession();
  const { insert } = useTable("actions");
  const navigate = useNavigate();
  const fields: FieldDef[] = [
    { name: "title", label: tr("What needs to happen"), type: "text", required: true, wide: true },
    { name: "description", label: tr("Background"), type: "textarea" },
    { name: "source_type", label: tr("Comes from"), type: "select", options: SOURCE_OPTIONS },
    { name: "source_label", label: tr("Reference"), type: "text", placeholder: `${tr("e.g.")} CMP-2026-004` },
    { name: "owner_id", label: tr("Owner"), type: "select", options, required: true },
    { name: "due_date", label: tr("Due date"), type: "date", required: true },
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
      title={tr("New action")}
      fields={fields}
      initial={{ food_safety: false, owner_id: me.id, due_date: inDays(14), ...initial }}
      submitLabel={tr("Create action")}
      onSubmit={async (v) => {
        const row = await insert.mutateAsync({
          ...(v as Partial<Action>),
          status: "open",
          created_by_agent: false,
        });
        toast.success(tr("{number} created", { number: row.number }));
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
  if (!a) return <NotFound what={tr("Action")} back={{ to: "/actions", label: tr("Actions") }} />;

  const editable = (a.status === "open" || a.status === "draft") && can("records.edit");
  const missing: string[] = [];
  if (!draft.action_taken.trim()) missing.push(tr("the action taken"));
  if (a.food_safety && !draft.root_cause.trim()) missing.push(tr("the root cause"));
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
        back={{ to: "/actions", label: tr("Actions") }}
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
                  { label: tr("Owner"), value: nameOf(a.owner_id) },
                  {
                    label: tr("Due"),
                    value: a.due_date
                      ? `${formatDate(a.due_date)} (${dueLabel(a.due_date).toLowerCase()})`
                      : "-",
                  },
                  {
                    label: tr("Comes from"),
                    value: <SourceLink type={a.source_type} id={a.source_id} label={a.source_label} />,
                  },
                  {
                    label: tr("Food safety"),
                    value: a.food_safety ? tr("Yes, root cause required") : tr("No"),
                  },
                  ...(a.description ? [{ label: tr("Background"), value: a.description, wide: true }] : []),
                  ...(a.created_by_agent
                    ? [{ label: tr("Origin"), value: tr("Prepared by the quality agent"), wide: true }]
                    : []),
                ]}
              />
            </Section>
            <Section title={tr("Investigation and follow-up")}>
              <div className="flex flex-col gap-4">
                <Field label={a.food_safety ? tr("Root cause") : tr("Root cause (optional)")} htmlFor="rc">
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
                  />
                </Field>
                <Field
                  label={tr("Preventive action")}
                  htmlFor="pa"
                  hint={tr("What stops it from happening again elsewhere.")}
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
                    <Button variant="secondary" onClick={() => save(draft, tr("Progress saved"))}>
                      {tr("Save progress")}
                    </Button>
                    <Button
                      disabled={missing.length > 0}
                      onClick={() =>
                        save(
                          { ...draft, status: "in_review", submitted_by: me.full_name },
                          tr("Submitted for verification"),
                        )
                      }
                    >
                      {tr("Submit for verification")}
                    </Button>
                    {missing.length ? (
                      <span className="text-[13px] text-muted">
                        {tr("Add {fields} to submit.", { fields: missing.join(tr(" and ")) })}
                      </span>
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
              <SideBlock title={tr("Verification")}>
                {canVerify ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[14px]">
                      {tr("Check that the action was carried out and is effective.")}
                    </p>
                    <Textarea
                      placeholder={tr("Note (required when sending back)")}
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
                          tr("{number} verified and closed", { number: a.number }),
                        )
                      }
                    >
                      {tr("Verify and close")}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!note.trim()}
                      onClick={() =>
                        save(
                          {
                            status: "open",
                            description: `${a.description ? a.description + "\n\n" : ""}${tr("Sent back by {name}", { name: me.full_name })}: ${note.trim()}`,
                          },
                          tr("Sent back to the owner"),
                        )
                      }
                    >
                      {tr("Send back")}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[14px] text-muted">
                    {isOwner || isSubmitter
                      ? tr(
                          "Someone other than the owner and the person who submitted it verifies this action.",
                        )
                      : tr("Waiting for verification by quality.")}
                  </p>
                )}
              </SideBlock>
            ) : null}
            {a.status === "closed" ? (
              <SideBlock title={tr("Closed")}>
                <p className="text-[14px]">
                  {tr("Verified by")} {a.verified_by ?? "-"}
                  <br />
                  <span className="text-muted">{formatDateTime(a.closed_at)}</span>
                </p>
              </SideBlock>
            ) : null}
            <SideBlock title={tr("History")}>
              <AuditTrail table="actions" id={a.id} />
            </SideBlock>
          </>
        }
      />
    </Page>
  );
}
