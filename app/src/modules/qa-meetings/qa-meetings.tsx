import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Action, QaMeeting } from "@/domain/types";
import { ACTION_STATUS } from "@/domain/status";
import { usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, SideBlock } from "@/components/app/detail";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { NewActionSheet } from "@/modules/actions/actions";
import { formatDate, formatDateTime, today } from "@/lib/format";
import { tr } from "@/lib/i18n";

type TextKey =
  "opening" | "action_items" | "complaints" | "maintenance" | "analyses" | "development" | "ccp" | "other";

const SECTIONS: { key: TextKey; label: () => string; hint: () => string }[] = [
  {
    key: "opening",
    label: () => tr("Opening and approval"),
    hint: () => tr("Minutes of the previous meeting approved, nothing special at the opening"),
  },
  {
    key: "action_items",
    label: () => tr("Action items"),
    hint: () => tr("Which action items were reviewed, which open action items were discussed, etc."),
  },
  {
    key: "complaints",
    label: () => tr("VSR / Complaints"),
    hint: () => tr("Were there complaints, were VSRs closed, etc."),
  },
  {
    key: "maintenance",
    label: () => tr("System maintenance"),
    hint: () =>
      tr(
        "Points of note from system maintenance (internal / external audits / hygiene rounds / pests / etc.)",
      ),
  },
  {
    key: "analyses",
    label: () => tr("Analyses"),
    hint: () => tr("How were the results, points of note, etc."),
  },
  {
    key: "development",
    label: () => tr("Product/process development"),
    hint: () =>
      tr(
        "Which projects are running (always include validation)? Are there changes in processes / instructions / procedures worth discussing?",
      ),
  },
  {
    key: "ccp",
    label: () => tr("CCP control"),
    hint: () => tr("Are there points of note or deviations regarding CCPs?"),
  },
  { key: "other", label: () => tr("Any other business"), hint: () => tr("Per person") },
];

const MEETING_STATUS = {
  draft: {
    get label() {
      return tr("Draft");
    },
    tone: "primary" as const,
  },
  archived: {
    get label() {
      return tr("Archived");
    },
    tone: "good" as const,
  },
};

/** Summary of actions created since the previous meeting (or the last 3 months). */
export function summarizeActions(actions: Action[], since: string, nameOf: (id: string | null) => string) {
  const list = actions
    .filter((a) => a.created_at.slice(0, 10) >= since)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (!list.length) return tr("No new actions since {date}.", { date: formatDate(since) });
  return [
    tr("Actions created since {date}:", { date: formatDate(since) }),
    ...list.map((a) => `- ${a.number} ${a.title} (${ACTION_STATUS[a.status].label}, ${nameOf(a.owner_id)})`),
  ].join("\n");
}

export function QaMeetingsPage() {
  const { can } = useReadySession();
  const { nameOf } = usePeople();
  const rows = useRows("qa_meetings", { order: { column: "meeting_date", ascending: false } });
  const actions = useRows("actions");
  const { insert } = useTable("qa_meetings");
  const navigate = useNavigate();
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const filtered = useFilteredRows(
    rows.data ?? [],
    query,
    React.useCallback((r: QaMeeting) => `${r.number} ${r.attendees ?? ""}`, []),
  );

  const create = async () => {
    setBusy(true);
    try {
      const prev = (rows.data ?? [])[0];
      const d = new Date();
      d.setMonth(d.getMonth() - 3);
      const since = prev?.meeting_date ?? d.toISOString().slice(0, 10);
      const row = await insert.mutateAsync({
        meeting_date: today(),
        action_items: summarizeActions(actions.data ?? [], since, nameOf),
      } as Partial<QaMeeting>);
      toast.success(tr("{number} created", { number: row.number }));
      void navigate({ to: "/qa-meetings/$id", params: { id: row.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader
        title={tr("QA/MT meeting")}
        description={tr("Minutes of the QA/MT meetings")}
        actions={
          can("records.edit") ? (
            <Button onClick={create} disabled={busy || actions.isLoading || rows.isLoading}>
              <Plus className="size-4" />
              {tr("New meeting")}
            </Button>
          ) : null
        }
      />
      <ListToolbar query={query} onQuery={setQuery} />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState title={tr("No meetings recorded yet.")} />
      ) : (
        <RecordList>
          {filtered.map((r) => (
            <RecordRow
              key={r.id}
              to="/qa-meetings/$id"
              params={{ id: r.id }}
              reference={r.number}
              title={formatDate(r.meeting_date)}
              meta={r.attendees ?? undefined}
              status={MEETING_STATUS[r.status]}
            />
          ))}
        </RecordList>
      )}
    </Page>
  );
}

export function QaMeetingDetailPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const { nameOf } = usePeople();
  const q = useRow("qa_meetings", id);
  const { update } = useTable("qa_meetings");
  const review = useRows("actions", { eq: { status: "in_review" } });
  const [draft, setDraft] = React.useState<Partial<QaMeeting>>({});
  const [busy, setBusy] = React.useState(false);
  const [creatingAction, setCreatingAction] = React.useState(false);
  const m = q.data;

  React.useEffect(() => {
    if (m) setDraft(m);
  }, [m?.id, m?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <PageLoading />;
  if (!m) return <NotFound what={tr("Meeting")} back={{ to: "/qa-meetings", label: tr("QA/MT meeting") }} />;

  const editable = m.status === "draft" && can("records.edit");
  const save = async (archive: boolean) => {
    setBusy(true);
    try {
      const patch: Partial<QaMeeting> = {
        meeting_date: draft.meeting_date ?? m.meeting_date,
        attendees: draft.attendees ?? null,
        ...Object.fromEntries(SECTIONS.map((s) => [s.key, draft[s.key] ?? null])),
        ...(archive ? { status: "archived" as const } : {}),
      };
      await update.mutateAsync({ id: m.id, patch });
      toast.success(archive ? tr("Meeting archived") : tr("Saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader
        back={{ to: "/qa-meetings", label: tr("QA/MT meeting") }}
        eyebrow={<span className="num">{m.number}</span>}
        title={tr("QA/MT meeting")}
        actions={
          <div className="flex items-center gap-2">
            <StatusPill tone={MEETING_STATUS[m.status].tone}>{MEETING_STATUS[m.status].label}</StatusPill>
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
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={tr("Meeting date")} htmlFor="md">
                <Input
                  id="md"
                  type="date"
                  disabled={!editable}
                  value={draft.meeting_date ?? ""}
                  onChange={(e) => setDraft({ ...draft, meeting_date: e.target.value })}
                />
              </Field>
              <Field label={tr("Present")} htmlFor="att">
                <Input
                  id="att"
                  disabled={!editable}
                  placeholder={tr("Who was present")}
                  value={draft.attendees ?? ""}
                  onChange={(e) => setDraft({ ...draft, attendees: e.target.value })}
                />
              </Field>
            </div>
            {SECTIONS.map((s) => (
              <Field key={s.key} label={s.label()} htmlFor={s.key}>
                <Textarea
                  id={s.key}
                  rows={s.key === "action_items" ? 8 : 4}
                  disabled={!editable}
                  placeholder={s.hint()}
                  value={draft[s.key] ?? ""}
                  onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })}
                />
              </Field>
            ))}
            {editable ? (
              <div className="flex items-center justify-between gap-2 border-t pt-4">
                <Button variant="secondary" disabled={busy} onClick={() => save(false)}>
                  {tr("Save (interim)")}
                </Button>
                <Button disabled={busy} onClick={() => save(true)}>
                  {tr("Archive")}
                </Button>
              </div>
            ) : m.status === "archived" ? (
              <p className="text-[14px] text-muted">
                {tr("Archived by {name} on {date}.", {
                  name: m.archived_by ?? "-",
                  date: formatDateTime(m.archived_at),
                })}
              </p>
            ) : null}
          </div>
        }
        side={
          <>
            <SideBlock title={tr("To review in this meeting")}>
              {review.isLoading ? (
                <Loading />
              ) : (review.data ?? []).length === 0 ? (
                <p className="text-[14px] text-muted">{tr("No actions waiting for review.")}</p>
              ) : (
                <ul className="flex flex-col gap-2 text-[14px]">
                  {(review.data ?? []).map((a) => (
                    <li key={a.id}>
                      <Link
                        to="/actions/$id"
                        params={{ id: a.id }}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        <span className="num">{a.number}</span> {a.title}
                      </Link>
                      <div className="text-muted">
                        {nameOf(a.owner_id)}
                        {a.due_date ? `, ${formatDate(a.due_date)}` : ""}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SideBlock>
            <SideBlock title={tr("History")}>
              <AuditTrail table="qa_meetings" id={m.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{ source_type: "qa_meetings", source_id: m.id, source_label: m.number }}
      />
    </Page>
  );
}
