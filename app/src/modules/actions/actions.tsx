import * as React from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { Action } from "@/domain/types";
import { ACTION_STATUS } from "@/domain/status";
import { usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock, SourceLink } from "@/components/app/detail";
import { FormFields, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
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
    value: "deliveries",
    get label() {
      return tr("Goods in");
    },
  },
  {
    value: "suppliers",
    get label() {
      return tr("Supplier");
    },
  },
  {
    value: "system_maintenance",
    get label() {
      return tr("System maintenance");
    },
  },
  {
    value: "machine_validations",
    get label() {
      return tr("Machine validation");
    },
  },
  {
    value: "qa_meetings",
    get label() {
      return tr("QA/MT meeting");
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
    </Page>
  );
}

const YES_NO = [
  {
    value: "yes",
    get label() {
      return tr("Yes");
    },
  },
  {
    value: "no",
    get label() {
      return tr("No");
    },
  },
];

export const RELATED_TO_OPTIONS = [
  {
    value: "quality",
    get label() {
      return tr("Quality");
    },
  },
  {
    value: "food_safety",
    get label() {
      return tr("Food safety");
    },
  },
  {
    value: "other",
    get label() {
      return tr("Other");
    },
  },
];

const labelOf = (opts: { value: string; label: string }[], v: string | null | undefined) =>
  opts.find((o) => o.value === v)?.label ?? v ?? "-";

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
  const cps = useRows("control_points", { order: { column: "code", ascending: true } });
  const navigate = useNavigate();
  const [values, setValues] = React.useState<FormValues>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues({
        owner_id: me.id,
        due_date: inDays(14),
        title: initial?.title ?? "",
        root_cause_required: initial?.root_cause_required ? "yes" : "",
        related_to: initial?.related_to ?? "",
        cp_linked: "",
      });
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const fields: FieldDef[] = [
    { name: "title", label: tr("What needs to happen"), type: "textarea", required: true, wide: true },
    {
      name: "root_cause_required",
      label: tr("Root cause analysis needed?"),
      type: "select",
      options: YES_NO,
      required: true,
    },
    {
      name: "related_to",
      label: tr("Action related to"),
      type: "select",
      options: RELATED_TO_OPTIONS,
      required: true,
    },
    {
      name: "cp_linked",
      label: tr("Action linked to an ABM/OBM/CCP?"),
      type: "select",
      options: YES_NO,
      required: true,
    },
    ...(values.cp_linked === "yes"
      ? [
          {
            name: "control_point_id",
            label: tr("ABM/OBM/CCP"),
            type: "select" as const,
            required: true,
            options: (cps.data ?? []).map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
          },
        ]
      : []),
    { name: "owner_id", label: tr("Owner"), type: "select", options, required: true },
    { name: "due_date", label: tr("Due date"), type: "date", required: true },
  ];

  const submit = async () => {
    const e = validate(fields, values);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const row = await insert.mutateAsync({
        title: String(values.title).trim(),
        source_type: initial?.source_type ?? null,
        source_id: initial?.source_id ?? null,
        source_label: initial?.source_label ?? null,
        root_cause_required: values.root_cause_required === "yes",
        food_safety: values.related_to === "food_safety",
        related_to: values.related_to as Action["related_to"],
        control_point_id: values.cp_linked === "yes" ? (values.control_point_id as string) : null,
        owner_id: values.owner_id as string,
        due_date: values.due_date as string,
        status: "open",
        created_by_agent: false,
      });
      toast.success(tr("{number} created", { number: row.number }));
      onOpenChange(false);
      void navigate({ to: "/actions/$id", params: { id: row.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("New action")}
      centered
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? tr("Saving…") : tr("Create action")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label={tr("Comes from")}>
            <Input value={labelOf(SOURCE_OPTIONS, initial?.source_type)} disabled readOnly />
          </Field>
          <Field label={tr("Reference")}>
            <Input value={initial?.source_label ?? "-"} disabled readOnly />
          </Field>
        </div>
        <FormFields
          fields={fields}
          values={values}
          onChange={(name, v) => setValues((prev) => ({ ...prev, [name]: v }))}
          errors={errors}
        />
      </div>
    </Sheet>
  );
}

/** Filled-in text for someone who may read but not edit; says so when it is still empty. */
function ReadOnlyText({ id, value }: { id: string; value: string }) {
  return (
    <p
      id={id}
      className="min-h-11 whitespace-pre-line rounded-[var(--radius-control)] border border-line bg-surface/60 px-3 py-2.5 text-[15px]"
    >
      {value.trim() ? value : <span className="text-muted">{tr("Not filled in yet")}</span>}
    </p>
  );
}

export function ActionDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const q = useRow("actions", id);
  const cp = useRow("control_points", q.data?.control_point_id ?? undefined);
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

  if (q.isLoading) return <PageLoading />;
  if (!a) return <NotFound what={tr("Action")} back={{ to: "/actions", label: tr("Actions") }} />;

  const isOwner = a.owner_id === me.id;
  const dirty =
    draft.root_cause !== (a.root_cause ?? "") ||
    draft.action_taken !== (a.action_taken ?? "") ||
    draft.preventive_action !== (a.preventive_action ?? "");
  const rca = a.root_cause_required;
  const editable = (a.status === "open" || a.status === "draft") && isOwner;
  const missing: string[] = [];
  if (rca && !draft.root_cause.trim()) missing.push(tr("the root cause"));
  if (!draft.action_taken.trim()) missing.push(tr("the action taken"));
  if (rca && !draft.preventive_action.trim()) missing.push(tr("the preventive action"));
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
                  { label: tr("Root cause analysis needed?"), value: rca ? tr("Yes") : tr("No") },
                  { label: tr("Action related to"), value: labelOf(RELATED_TO_OPTIONS, a.related_to) },
                  {
                    label: tr("Action linked to an ABM/OBM/CCP?"),
                    value: a.control_point_id
                      ? cp.data
                        ? `${tr("Yes")}: ${cp.data.code} ${cp.data.name}`
                        : tr("Yes")
                      : tr("No"),
                  },
                  ...(a.description ? [{ label: tr("Notes"), value: a.description, wide: true }] : []),
                  ...(a.review_note
                    ? [{ label: tr("Note from QA meeting"), value: a.review_note, wide: true }]
                    : []),
                  ...(a.created_by_agent
                    ? [{ label: tr("Origin"), value: tr("Prepared by the quality agent"), wide: true }]
                    : []),
                ]}
              />
            </Section>
            <Section title={tr("Handling")}>
              <div className="flex flex-col gap-4">
                {!editable && (a.status === "open" || a.status === "draft") ? (
                  <p className="rounded-[var(--radius-control)] bg-primary-tint/60 px-3.5 py-2.5 text-[14px] text-foreground">
                    {tr("Only the owner, {name}, can handle this action.", { name: nameOf(a.owner_id) })}
                  </p>
                ) : null}
                {rca ? (
                  <Field label={tr("Root cause")} htmlFor="rc">
                    {editable ? (
                      <Textarea
                        id="rc"
                        value={draft.root_cause}
                        onChange={(e) => setDraft({ ...draft, root_cause: e.target.value })}
                        placeholder={tr("Why did it happen? Ask why until you reach a cause you can remove.")}
                      />
                    ) : (
                      <ReadOnlyText id="rc" value={draft.root_cause} />
                    )}
                  </Field>
                ) : null}
                <Field label={tr("Action taken")} htmlFor="at">
                  {editable ? (
                    <Textarea
                      id="at"
                      value={draft.action_taken}
                      onChange={(e) => setDraft({ ...draft, action_taken: e.target.value })}
                    />
                  ) : (
                    <ReadOnlyText id="at" value={draft.action_taken} />
                  )}
                </Field>
                {rca ? (
                  <Field
                    label={tr("Preventive action")}
                    htmlFor="pa"
                    hint={tr("What stops it from happening again elsewhere.")}
                  >
                    {editable ? (
                      <Textarea
                        id="pa"
                        value={draft.preventive_action}
                        onChange={(e) => setDraft({ ...draft, preventive_action: e.target.value })}
                      />
                    ) : (
                      <ReadOnlyText id="pa" value={draft.preventive_action} />
                    )}
                  </Field>
                ) : null}
                {editable ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={!dirty}
                      onClick={() => save(draft, tr("Progress saved"))}
                    >
                      {tr("Save progress")}
                    </Button>
                    <Button
                      disabled={missing.length > 0}
                      onClick={() =>
                        save(
                          { ...draft, status: "in_review", submitted_by: me.full_name },
                          tr("Submitted for the QA meeting"),
                        )
                      }
                    >
                      {tr("Submit for QA meeting")}
                    </Button>
                    {dirty ? (
                      <span className="text-[13px] font-medium text-warn">{tr("Unsaved changes")}</span>
                    ) : null}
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
              <SideBlock title={tr("Review in QA meeting")}>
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
                          tr("{number} approved and archived", { number: a.number }),
                        )
                      }
                    >
                      {tr("Approve and archive")}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!note.trim()}
                      onClick={() =>
                        save(
                          {
                            status: "open",
                            review_note: `${tr("Sent back by {name}", { name: me.full_name })}: ${note.trim()}`,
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
              <SideBlock title={tr("Archive")}>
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
