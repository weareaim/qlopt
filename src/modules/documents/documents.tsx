import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { DocumentRow, DocumentVersion } from "@/domain/types";
import { VERSION_STATUS } from "@/domain/status";
import { usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading, NotFound, Panel } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { daysFromToday, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DocumentBody } from "./body";

const SECTIONS = ["Management system", "HACCP", "Procedures", "Work instructions"];

function reviewLabel(date: string | null): string | null {
  if (!date) return null;
  const d = daysFromToday(date);
  if (d === 0) return "Review due today";
  if (d > 0) return `Review due in ${d} ${d === 1 ? "day" : "days"}`;
  return `Review ${-d} ${d === -1 ? "day" : "days"} overdue`;
}
const reviewOverdue = (doc: DocumentRow) => !!doc.review_due_on && daysFromToday(doc.review_due_on) < 0;

/** Versions are text ("1", "2"...). The next one is the highest number plus one. */
function nextVersion(versions: DocumentVersion[]): string {
  const max = versions.reduce((m, v) => Math.max(m, Number.parseInt(v.version, 10) || 0), 0);
  return String(max + 1);
}

export function DocumentsPage() {
  const { can } = useReadySession();
  const { nameOf } = usePeople();
  const rows = useRows("documents", { order: { column: "code" } });
  const versions = useRows("document_versions");
  const [filter, setFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const all = rows.data ?? [];
  const awaiting = new Set(
    (versions.data ?? []).filter((v) => v.status === "in_review").map((v) => v.document_id),
  );

  const groups: Record<string, (d: DocumentRow) => boolean> = {
    all: () => true,
    awaiting: (d) => awaiting.has(d.id),
    review: reviewOverdue,
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback(
      (d: DocumentRow) => `${d.code} ${d.title} ${d.section} ${nameOf(d.owner_id)}`,
      [nameOf],
    ),
  );
  const sections = [...new Set(filtered.map((d) => d.section))].sort((a, b) => {
    const ia = SECTIONS.indexOf(a);
    const ib = SECTIONS.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });

  return (
    <Page>
      <PageHeader
        title="Documents"
        description="The quality manual, with version control and approval by a second person."
        actions={
          can("documents.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              New document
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
          { value: "awaiting", label: "Awaiting approval", count: all.filter(groups.awaiting).length },
          { value: "review", label: "Review overdue", count: all.filter(groups.review).length },
        ]}
        placeholder="Search documents"
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        sections.map((s) => {
          const docs = filtered.filter((d) => d.section === s);
          return (
            <Section key={s} title={s} aside={docs.length}>
              <RecordList>
                {docs.map((d) => (
                  <RecordRow
                    key={d.id}
                    to="/documents/$id"
                    params={{ id: d.id }}
                    reference={d.code}
                    title={d.title}
                    meta={[
                      nameOf(d.owner_id),
                      d.current_version ? `v${d.current_version}` : "Not approved yet",
                      reviewLabel(d.review_due_on),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    status={awaiting.has(d.id) ? VERSION_STATUS.in_review : undefined}
                    tone={reviewOverdue(d) ? "bad" : undefined}
                  />
                ))}
              </RecordList>
            </Section>
          );
        })
      ) : (
        <EmptyState
          title="No documents here"
          text="Procedures, work instructions and the HACCP plan you add will appear in this list."
        />
      )}
      <NewDocumentSheet
        open={creating}
        onOpenChange={setCreating}
        sections={[...new Set([...SECTIONS, ...all.map((d) => d.section)])]}
      />
    </Page>
  );
}

function NewDocumentSheet({
  open,
  onOpenChange,
  sections,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sections: string[];
}) {
  const { me } = useReadySession();
  const { options } = usePeople();
  const docs = useTable("documents");
  const vers = useTable("document_versions");
  const navigate = useNavigate();
  const fields: FieldDef[] = [
    { name: "code", label: "Code", type: "text", required: true, placeholder: "e.g. PR-12" },
    {
      name: "section",
      label: "Section",
      type: "select",
      options: sections.map((s) => ({ value: s, label: s })),
      required: true,
    },
    { name: "title", label: "Title", type: "text", required: true, wide: true },
    { name: "owner_id", label: "Owner", type: "select", options, required: true },
    { name: "review_due_on", label: "Review due", type: "date", required: true },
    {
      name: "read_and_understood",
      label: "Read and understood",
      type: "switch",
      hint: "Staff confirm they have read each approved version.",
    },
  ];
  const inAYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="New document"
      description="Starts as draft version 1. It becomes current once someone else approves it."
      fields={fields}
      initial={{ owner_id: me.id, review_due_on: inAYear, read_and_understood: false }}
      submitLabel="Create document"
      onSubmit={async (v) => {
        const doc = await docs.insert.mutateAsync({ ...(v as Partial<DocumentRow>), current_version: null });
        await vers.insert.mutateAsync({
          document_id: doc.id,
          version: "1",
          status: "draft",
          change_reason: "First issue",
          body: "",
          authors: [me.full_name],
          file_name: null,
          submitted_by: null,
          submitted_at: null,
          approved_by: null,
          approved_at: null,
        });
        toast.success(`${doc.code} created`);
        void navigate({ to: "/documents/$id", params: { id: doc.id } });
      }}
    />
  );
}

export function DocumentDetailPage({ id }: { id: string }) {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const q = useRow("documents", id);
  const vq = useRows("document_versions", { eq: { document_id: id } });
  const docs = useTable("documents");
  const vers = useTable("document_versions");
  const [sheet, setSheet] = React.useState<
    null | { mode: "new" } | { mode: "edit"; version: DocumentVersion }
  >(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const d = q.data;

  if (q.isLoading || vq.isLoading) return <Loading />;
  if (!d) return <NotFound what="Document" back={{ to: "/documents", label: "Documents" }} />;

  const versions = [...(vq.data ?? [])].sort(
    (a, b) => (Number.parseInt(b.version, 10) || 0) - (Number.parseInt(a.version, 10) || 0),
  );
  const current =
    versions.find((v) => v.status === "approved" && v.version === d.current_version) ??
    versions.find((v) => v.status === "approved");
  const pending = versions.find((v) => v.status === "draft" || v.status === "in_review");
  const isSubmitter =
    (!!pending?.submitted_by && pending.submitted_by === me.full_name) ||
    (pending?.authors ?? []).includes(me.full_name);
  const canApprove = pending?.status === "in_review" && can("documents.approve") && !isSubmitter;

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } finally {
      setBusy(false);
    }
  };

  const approve = (v: DocumentVersion) =>
    run(async () => {
      await vers.update.mutateAsync({
        id: v.id,
        patch: { status: "approved", approved_by: me.full_name, approved_at: new Date().toISOString() },
      });
      for (const old of versions.filter((x) => x.status === "approved" && x.id !== v.id)) {
        await vers.update.mutateAsync({ id: old.id, patch: { status: "superseded" } });
      }
      await docs.update.mutateAsync({ id: d.id, patch: { current_version: v.version } });
      setNote("");
    }, `Version ${v.version} approved and now current`);

  const returnToAuthor = (v: DocumentVersion) =>
    run(async () => {
      await vers.update.mutateAsync({
        id: v.id,
        patch: {
          status: "draft",
          change_reason: `${v.change_reason}\n\nReturned by ${me.full_name}: ${note.trim()}`,
        },
      });
      setNote("");
    }, "Returned to the author");

  return (
    <Page>
      <PageHeader
        back={{ to: "/documents", label: "Documents" }}
        eyebrow={<span className="num">{d.code}</span>}
        title={d.title}
        actions={
          <>
            {can("documents.edit") && !pending ? (
              <Button onClick={() => setSheet({ mode: "new" })}>
                <Plus />
                New version
              </Button>
            ) : null}
          </>
        }
      />
      <DetailLayout
        main={
          <>
            {pending ? (
              <Section
                title={`Version ${pending.version}, ${VERSION_STATUS[pending.status].label.toLowerCase()}`}
              >
                <Panel className="p-5">
                  <p className="whitespace-pre-line text-[14.5px]">
                    <span className="text-muted">Change: </span>
                    {pending.change_reason}
                  </p>
                  {pending.status === "in_review" ? (
                    <p className="mt-1 text-[13.5px] text-muted">
                      Submitted by {pending.submitted_by ?? "-"}, {formatDateTime(pending.submitted_at)}
                    </p>
                  ) : null}
                  <details className="group mt-4 border-t border-line pt-3">
                    <summary className="cursor-pointer text-[14px] text-primary">Show proposed text</summary>
                    <div className="mt-3">
                      <DocumentBody text={pending.body} />
                    </div>
                  </details>
                  {pending.status === "draft" && can("documents.edit") ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => setSheet({ mode: "edit", version: pending })}
                      >
                        Edit draft
                      </Button>
                      <Button
                        disabled={busy || !pending.body?.trim()}
                        onClick={() =>
                          run(
                            () =>
                              vers.update.mutateAsync({
                                id: pending.id,
                                patch: {
                                  status: "in_review",
                                  submitted_by: me.full_name,
                                  submitted_at: new Date().toISOString(),
                                },
                              }),
                            "Submitted for approval",
                          )
                        }
                      >
                        Submit for approval
                      </Button>
                      {!pending.body?.trim() ? (
                        <span className="self-center text-[13px] text-muted">Add the text to submit.</span>
                      ) : null}
                    </div>
                  ) : null}
                  {pending.status === "in_review" ? (
                    <div className="mt-4 border-t border-line pt-4">
                      {canApprove ? (
                        <div className="flex flex-col gap-3">
                          <p className="text-[14px]">
                            Read the proposed text and the change. Approving makes it the current version.
                          </p>
                          <Textarea
                            placeholder="Note (required when returning)"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                          />
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Button disabled={busy} onClick={() => approve(pending)}>
                              Approve version {pending.version}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy || !note.trim()}
                              onClick={() => returnToAuthor(pending)}
                            >
                              Return to author
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[14px] text-muted">
                          {isSubmitter && can("documents.approve")
                            ? "Approval needs someone other than the author."
                            : "Waiting for approval by quality."}
                        </p>
                      )}
                    </div>
                  ) : null}
                </Panel>
              </Section>
            ) : null}

            <Section
              title={current ? `Current version ${current.version}` : "Current version"}
              aside={current ? `Approved ${formatDate(current.approved_at?.slice(0, 10))}` : undefined}
            >
              {current ? (
                <Panel className="px-5 py-6 md:px-8 md:py-8">
                  <DocumentBody text={current.body} />
                </Panel>
              ) : (
                <EmptyState
                  title="No approved version yet"
                  text="The document becomes available once a version is approved by someone other than the author."
                />
              )}
            </Section>

            <Section title="Version history">
              <ol className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                {versions.map((v) => (
                  <li key={v.id} className="px-4 py-3.5 md:px-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[15px] font-medium">Version {v.version}</span>
                      <StatusPill tone={VERSION_STATUS[v.status].tone}>
                        {VERSION_STATUS[v.status].label}
                      </StatusPill>
                    </div>
                    <p className="mt-0.5 whitespace-pre-line text-[14px]">{v.change_reason}</p>
                    <p className="mt-0.5 text-[13.5px] text-muted">
                      {[
                        v.submitted_by
                          ? `Submitted by ${v.submitted_by}, ${formatDate(v.submitted_at?.slice(0, 10))}`
                          : "Not submitted yet",
                        v.approved_by
                          ? `approved by ${v.approved_by}, ${formatDate(v.approved_at?.slice(0, 10))}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
          </>
        }
        side={
          <>
            <SideBlock title="Review">
              <p className={cn("text-[15px]", reviewOverdue(d) && "text-bad")}>
                {formatDate(d.review_due_on)}
              </p>
              <p className={cn("text-[13.5px]", reviewOverdue(d) ? "text-bad" : "text-muted")}>
                {reviewLabel(d.review_due_on) ?? "No review date"}
              </p>
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-[13px] text-muted">Owner</p>
                <p className="text-[15px]">{nameOf(d.owner_id)}</p>
              </div>
              <div className="mt-3">
                <p className="text-[13px] text-muted">Section</p>
                <p className="text-[15px]">{d.section}</p>
              </div>
            </SideBlock>
            <SideBlock title="History">
              <AuditTrail table="documents" id={d.id} />
            </SideBlock>
          </>
        }
      />
      <VersionSheet
        open={!!sheet}
        onOpenChange={(o) => !o && setSheet(null)}
        title={
          sheet?.mode === "edit"
            ? `Edit version ${sheet.version.version}`
            : `New version ${nextVersion(versions)}`
        }
        initial={
          sheet?.mode === "edit"
            ? { change_reason: sheet.version.change_reason, body: sheet.version.body ?? "" }
            : { change_reason: "", body: current?.body ?? "" }
        }
        onSave={async (values) => {
          if (sheet?.mode === "edit") {
            const authors = sheet.version.authors ?? [];
            await vers.update.mutateAsync({
              id: sheet.version.id,
              patch: {
                ...values,
                authors: authors.includes(me.full_name) ? authors : [...authors, me.full_name],
              },
            });
            toast.success("Draft saved");
          } else {
            const version = nextVersion(versions);
            await vers.insert.mutateAsync({
              document_id: d.id,
              version,
              status: "draft",
              ...values,
              authors: [me.full_name],
              file_name: null,
              submitted_by: null,
              submitted_at: null,
              approved_by: null,
              approved_at: null,
            });
            toast.success(`Draft version ${version} created`);
          }
        }}
      />
    </Page>
  );
}

function VersionSheet({
  open,
  onOpenChange,
  title,
  initial,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  initial: { change_reason: string; body: string };
  onSave: (v: { change_reason: string; body: string }) => Promise<void>;
}) {
  const [values, setValues] = React.useState(initial);
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setValues(initial);
      setError(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    if (!values.change_reason.trim()) return setError("Change reason is required");
    setBusy(true);
    try {
      await onSave({ change_reason: values.change_reason.trim(), body: values.body });
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={title}
      description="Saved as a draft. Submit it for approval when it is ready."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save draft"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="What changed and why" htmlFor="v-reason" required error={error}>
          <Input
            id="v-reason"
            value={values.change_reason}
            onChange={(e) => setValues({ ...values, change_reason: e.target.value })}
          />
        </Field>
        <Field
          label="Text"
          htmlFor="v-body"
          hint='Leave an empty line between paragraphs. Start a line with "- " for a bullet.'
        >
          <Textarea
            id="v-body"
            rows={16}
            className="min-h-72"
            value={values.body}
            onChange={(e) => setValues({ ...values, body: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}
