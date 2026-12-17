import * as React from "react";
import { AI_FORMS } from "@/app/ai-forms";
import { AiUploadBar, linkExtraction, type Extraction } from "@/components/app/ai-upload";
import { useOpenForDocument } from "@/app/ai-forms";
import { Paperclip, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import type { SystemMaintenance } from "@/domain/types";
import { useListOptions, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, EmptyState, Loading, NotFound, PageLoading } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, Facts, SideBlock } from "@/components/app/detail";
import { FormFields, validate, type FieldDef, type FormValues } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { MAX_FILE_BYTES } from "@/data/repo";
import { ACCEPTED_FILES, FileView, formatBytes } from "@/modules/documents/file-view";
import { formatDate, today } from "@/lib/format";
import { NewActionSheet } from "@/modules/actions/actions";
import { tr } from "@/lib/i18n";

function useFields(): FieldDef[] {
  const types = useListOptions("maintenance_type");
  return [
    { name: "performed_on", label: tr("Date"), type: "date", required: true },
    {
      name: "maintenance_type",
      label: tr("Type of maintenance"),
      type: "select",
      options: types,
      required: true,
    },
    { name: "note", label: tr("Notes"), type: "textarea" },
  ];
}

export function MaintenancePage() {
  const { can } = useReadySession();
  const rows = useRows("system_maintenance", { order: { column: "performed_on", ascending: false } });
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  useOpenForDocument("maintenance.new", () => setCreating(true));
  const filtered = useFilteredRows(
    rows.data ?? [],
    query,
    React.useCallback((r: SystemMaintenance) => `${r.number} ${tr(r.maintenance_type)} ${r.note ?? ""}`, []),
  );
  return (
    <Page>
      <PageHeader
        title={tr("System maintenance")}
        description={tr("Maintenance of the quality system")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              {tr("New record")}
            </Button>
          ) : null
        }
      />
      <ListToolbar query={query} onQuery={setQuery} />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState title={tr("No maintenance recorded yet.")} />
      ) : (
        <RecordList>
          {filtered.map((r) => (
            <RecordRow
              key={r.id}
              to="/maintenance/$id"
              params={{ id: r.id }}
              reference={r.number}
              title={tr(r.maintenance_type)}
              meta={r.note ?? undefined}
              trailing={
                <span className="inline-flex items-center gap-2">
                  {r.attachment_path ? (
                    <Paperclip className="size-3.5" aria-label={tr("Attachment")} />
                  ) : null}
                  {formatDate(r.performed_on)}
                </span>
              }
            />
          ))}
        </RecordList>
      )}
      <NewMaintenanceSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function NewMaintenanceSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { repo } = useReadySession();
  const { insert, update } = useTable("system_maintenance");
  const navigate = useNavigate();
  const fields = useFields();
  const [values, setValues] = React.useState<FormValues>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues({ performed_on: today() });
      setErrors({});
      setFile(null);
    }
  }, [open]);

  const extraction = React.useRef<Extraction | null>(null);
  React.useEffect(() => {
    if (open) extraction.current = null;
  }, [open]);

  /** Saves with these values; throws when that fails. Used by the button and the document upload. */
  const save = async (v: FormValues) => {
    const e = validate(fields, v);
    if (file && file.size > MAX_FILE_BYTES) e.attachment = tr("The file is larger than 25 MB.");
    setErrors(e);
    if (Object.keys(e).length) throw new Error(tr("Fill in the required fields."));
    setBusy(true);
    try {
      const row = await insert.mutateAsync(v as Partial<SystemMaintenance>);
      const source = extraction.current?.result;
      if (file) {
        const path = await repo.uploadFile(`maintenance/${row.id}`, file);
        await update.mutateAsync({
          id: row.id,
          patch: {
            attachment_path: path,
            attachment_name: file.name,
            attachment_mime: file.type || null,
            attachment_size: file.size,
          },
        });
      } else if (source) {
        // The document the form was filled in from becomes the attachment.
        await update.mutateAsync({
          id: row.id,
          patch: {
            attachment_path: source.path,
            attachment_name: source.fileName,
            attachment_mime: source.mime ?? null,
            attachment_size: source.size ?? null,
          },
        });
      }
      await linkExtraction(extraction.current, "system_maintenance", row);
      toast.success(tr("Saved {number}", { number: row.number }));
      onOpenChange(false);
      void navigate({ to: "/maintenance/$id", params: { id: row.id } });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    try {
      await save(values);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== tr("Fill in the required fields.")) toast.error(msg);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("New system maintenance")}
      description={tr("The number is given automatically, for example 2026-SO-001.")}
      centered
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? tr("Saving…") : tr("Save")}
          </Button>
        </>
      }
    >
      <AiUploadBar
        upload={{
          form: "maintenance.new",
          table: "system_maintenance",
          profile: {
            ...AI_FORMS["maintenance.new"].profile,
            instructions:
              "performed_on: the date of the audit, review or maintenance. note: a short summary of what was done and the main findings, at most five lines.",
          },
        }}
        fields={fields}
        values={values}
        onApply={(v) => {
          setErrors({});
          setValues(v);
        }}
        saveWith={save}
        onExtraction={(x) => (extraction.current = x)}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-4"
      >
        <FormFields
          fields={fields}
          values={values}
          onChange={(n, v) => setValues((p) => ({ ...p, [n]: v }))}
          errors={errors}
        />
        <Field label={tr("Attachment")} htmlFor="f-attachment" error={errors.attachment}>
          {file ? (
            <div className="flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] border border-line px-3 py-2">
              <Paperclip className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate text-[14px]">{file.name}</span>
              <span className="shrink-0 text-[13px] text-muted">{formatBytes(file.size)}</span>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-primary-tint/60 hover:text-foreground"
              >
                <X className="size-4" />
                <span className="sr-only">{tr("Remove attachment")}</span>
              </button>
            </div>
          ) : (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-dashed border-line-strong px-3 py-2 text-[14px] font-medium text-primary hover:bg-primary-tint/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
              <Paperclip className="size-4" />
              {tr("Add attachment")}
              <input
                id="f-attachment"
                type="file"
                accept={ACCEPTED_FILES}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          )}
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}

export function MaintenanceDetailPage({ id }: { id: string }) {
  const { repo, can } = useReadySession();
  const q = useRow("system_maintenance", id);
  const { update } = useTable("system_maintenance");
  const [busy, setBusy] = React.useState(false);
  const [creatingAction, setCreatingAction] = React.useState(false);
  if (q.isLoading) return <PageLoading />;
  const r = q.data;
  if (!r)
    return <NotFound what={tr("Record")} back={{ to: "/maintenance", label: tr("System maintenance") }} />;

  const attach = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return toast.error(tr("The file is larger than 25 MB."));
    setBusy(true);
    try {
      const path = await repo.uploadFile(`maintenance/${r.id}`, file);
      await update.mutateAsync({
        id: r.id,
        patch: {
          attachment_path: path,
          attachment_name: file.name,
          attachment_mime: file.type || null,
          attachment_size: file.size,
        },
      });
      toast.success(tr("Attachment added"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader
        title={`${r.number} ${tr(r.maintenance_type)}`}
        description={tr("System maintenance")}
        actions={
          can("records.edit") ? (
            <Button variant="secondary" onClick={() => setCreatingAction(true)}>
              {tr("Create action")}
            </Button>
          ) : null
        }
      />
      <DetailLayout
        main={
          <div className="flex flex-col gap-8">
            <Facts
              items={[
                { label: tr("Number"), value: r.number },
                { label: tr("Date"), value: formatDate(r.performed_on) },
                { label: tr("Type of maintenance"), value: tr(r.maintenance_type) },
                { label: tr("Notes"), value: r.note, wide: true },
              ]}
            />
            <div>
              <h2 className="mb-3 text-[13px] text-muted">{tr("Attachment")}</h2>
              {r.attachment_path ? (
                <FileView
                  path={r.attachment_path}
                  name={r.attachment_name}
                  mime={r.attachment_mime}
                  size={r.attachment_size}
                />
              ) : (
                <p className="text-[14px] text-muted">{tr("No attachment yet.")}</p>
              )}
              {can("records.edit") ? (
                <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-[14px] text-primary">
                  <Paperclip className="size-4" />
                  {busy ? tr("Saving…") : r.attachment_path ? tr("Replace attachment") : tr("Add attachment")}
                  <input
                    type="file"
                    accept={ACCEPTED_FILES}
                    className="hidden"
                    disabled={busy}
                    onChange={(e) => void attach(e.target.files?.[0])}
                  />
                </label>
              ) : null}
            </div>
          </div>
        }
        side={
          <SideBlock title={tr("History")}>
            <AuditTrail table="system_maintenance" id={r.id} />
          </SideBlock>
        }
      />
      <NewActionSheet
        open={creatingAction}
        onOpenChange={setCreatingAction}
        initial={{ source_type: "system_maintenance", source_id: r.id, source_label: r.number }}
      />
    </Page>
  );
}
