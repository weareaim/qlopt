// Machine validation: release dossier for a new, replaced, changed or moved machine.
// Content and rules from Jan Posthumus' prototype; screens, storage and sign-off follow Qlopt.
import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Download, FileText, Paperclip, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type {
  MachineValidationTemplateRow,
  Action,
  Equipment,
  MachineValidation,
  MachineValidationSignoff,
  MvCheck,
  MvCheckStatus,
  MvClass,
  MvFile,
  MvStatus,
  MvTemplate,
} from "@/domain/types";
import {
  CHANGE_TYPES,
  applies,
  classOf,
  decidingIndex,
  missingSignoffs,
  newDossier,
  progressOf,
  releaseBlockers,
  forRole,
  type Blocker,
} from "@/domain/machine-validation";
import { ACTION_STATUS, MV_STATUS } from "@/domain/status";
import { useListOptions, usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { EmptyState, Loading, NotFound, Page, PageHeader, PageLoading, Section } from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, SideBlock } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MAX_FILE_BYTES } from "@/data/repo";
import { ACCEPTED_FILES, formatBytes } from "@/modules/documents/file-view";
import { NewActionSheet } from "@/modules/actions/actions";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AssignmentTags, RoleFilter } from "./roles";
import { tr, trn } from "@/lib/i18n";

const NEW_MACHINE = "__new";

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function MachineValidationPage() {
  const { can } = useReadySession();
  const rows = useRows("machine_validations", { order: { column: "created_at", ascending: false } });
  const equipment = useRows("equipment").data ?? [];
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState("open");
  const [creating, setCreating] = React.useState(false);
  const all = rows.data ?? [];
  const machineName = (id: string | null) => equipment.find((e) => e.id === id)?.name ?? "";
  const shown = all.filter((r) =>
    filter === "open" ? r.status === "open" : filter === "decided" ? r.status !== "open" : true,
  );
  const filtered = useFilteredRows(
    shown,
    query,
    React.useCallback(
      (r: MachineValidation) => `${r.number} ${r.title} ${machineName(r.equipment_id)}`,
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [equipment],
    ),
  );
  const open = all.filter((r) => r.status === "open").length;
  return (
    <Page>
      <PageHeader
        title={tr("Machine validation")}
        description={tr("Release of new and changed machines")}
        actions={
          can("records.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              {tr("New validation")}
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
          { value: "open", label: tr("In progress"), count: open },
          { value: "decided", label: tr("Decided"), count: all.length - open },
          { value: "all", label: tr("All"), count: all.length },
        ]}
      />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            filter === "open" ? tr("No machine validations in progress.") : tr("No machine validations here.")
          }
          text={tr(
            "Start a validation before a new, replaced, changed or moved machine goes into production.",
          )}
        />
      ) : (
        <RecordList>
          {filtered.map((r) => {
            const cls = classOf(r.template, r.decision);
            const p = progressOf(r.template, r.checks, cls);
            return (
              <RecordRow
                key={r.id}
                to="/machine-validation/$id"
                params={{ id: r.id }}
                reference={r.number}
                title={r.title}
                meta={[
                  machineName(r.equipment_id),
                  cls ? tr(r.template.classes[cls].label) : tr("Class not determined"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                status={MV_STATUS[r.status]}
                trailing={r.status === "open" && cls ? <span className="num">{p.percent}%</span> : undefined}
              />
            );
          })}
        </RecordList>
      )}
      <NewValidationSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

export function NewValidationSheet({
  open,
  onOpenChange,
  equipmentId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  equipmentId?: string;
}) {
  const { insert } = useTable("machine_validations");
  const orgTemplate = (useRows("machine_validation_templates").data ?? [])[0] as
    MachineValidationTemplateRow | undefined;
  const eqTable = useTable("equipment");
  const equipment = useRows("equipment", { order: { column: "code" } }).data ?? [];
  const navigate = useNavigate();
  // Machines first, then other equipment (a replaced instrument can be validated too).
  const machines = equipment
    .filter((e) => e.active)
    .sort((a, b) => Number(b.kind === "Machine") - Number(a.kind === "Machine"));
  const fields: FieldDef[] = [
    {
      name: "title",
      label: tr("What is being validated"),
      type: "text",
      required: true,
      placeholder: tr("For example: new slicer line 2"),
      wide: true,
    },
    {
      name: "equipment_id",
      label: tr("Machine"),
      type: "select",
      required: true,
      options: [
        { value: NEW_MACHINE, label: tr("New machine (add to equipment)") },
        ...machines.map((e) => ({ value: e.id, label: `${e.code} ${e.name}` })),
      ],
    },
    {
      name: "machine_name",
      label: tr("Name of the new machine"),
      type: "text",
      required: true,
      hint: tr("It is added to Equipment with its own code."),
      showIf: (v) => v.equipment_id === NEW_MACHINE,
    },
    { name: "location", label: tr("Location"), type: "text" },
    { name: "supplier", label: tr("Supplier"), type: "text" },
    { name: "serial", label: tr("Serial number or year of manufacture"), type: "text" },
    {
      name: "change_type",
      label: tr("Type of change"),
      type: "select",
      options: CHANGE_TYPES.map((v) => ({ value: v, label: tr(v) })),
    },
    { name: "reason", label: tr("Reason for the change"), type: "textarea", wide: true },
  ];

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("New machine validation")}
      description={tr("The number is given automatically, for example 2026-MV-001.")}
      fields={fields}
      initial={{ equipment_id: equipmentId ?? "" }}
      submitLabel={tr("Start validation")}
      upload={{
        form: "machine-validation.new",
        table: "machine_validations",
        profile: {
          entity:
            "the start of a release and validation dossier for a new, replaced, changed or moved machine in food production",
          accepts: [
            "quotation for a machine",
            "order confirmation",
            "EC declaration of conformity",
            "machine manual",
            "machine data sheet",
            "delivery note of a machine",
          ],
          instructions:
            "title is a short description such as 'New vacuum packer line 1'. machine_name is make and model. serial is the serial number or the year of manufacture. Read change_type only when the document says it replaces or changes an existing machine.",
          neverFill: ["equipment_id"],
          autoSave: false,
        },
      }}
      onSubmit={async (v) => {
        let equipment_id = String(v.equipment_id ?? "");
        const name = String(v.machine_name ?? "").trim();
        if (equipment_id === NEW_MACHINE) {
          if (!name) throw new Error(tr("Fill in the name of the new machine."));
          const eq = await eqTable.insert.mutateAsync({
            code: machineCode(equipment),
            name,
            kind: "Machine",
            location: (v.location as string | null) || null,
            tolerance: null,
            interval_months: 12,
            last_calibrated_on: null,
            next_due_on: null,
            active: true,
          });
          equipment_id = eq.id;
        }
        const row = await insert.mutateAsync({
          ...newDossier(orgTemplate?.template),
          title: String(v.title).trim(),
          equipment_id,
          fields: Object.fromEntries(
            (["supplier", "serial", "change_type", "reason"] as const)
              .map((k) => [k, String(v[k] ?? "").trim()])
              .filter(([, val]) => val),
          ),
          status: "open",
        });
        toast.success(tr("Saved {number}", { number: row.number }));
        void navigate({ to: "/machine-validation/$id", params: { id: row.id } });
        return row;
      }}
    />
  );
}

/** Next free MA-NN code. */
function machineCode(all: Equipment[]): string {
  const used = all
    .map((e) => /^MA-(\d+)$/i.exec(e.code)?.[1])
    .filter(Boolean)
    .map(Number);
  const n = (used.length ? Math.max(...used) : 0) + 1;
  return `MA-${String(n).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Dossier
// ---------------------------------------------------------------------------

type Draft = Pick<
  MachineValidation,
  | "title"
  | "equipment_id"
  | "fields"
  | "decision"
  | "checks"
  | "files"
  | "go_live_on"
  | "qa_conclusion"
  | "release_conditions"
  | "valid_for"
>;

function toDraft(v: MachineValidation): Draft {
  return {
    title: v.title,
    equipment_id: v.equipment_id,
    fields: v.fields ?? {},
    decision: v.decision ?? {},
    checks: v.checks ?? {},
    files: v.files ?? [],
    go_live_on: v.go_live_on,
    qa_conclusion: v.qa_conclusion,
    release_conditions: v.release_conditions,
    valid_for: v.valid_for,
  };
}

export function MachineValidationDetailPage({ id }: { id: string }) {
  const { can, repo, me } = useReadySession();
  const q = useRow("machine_validations", id);
  const { update } = useTable("machine_validations");
  const signoffsQ = useRows("machine_validation_signoffs", { eq: { validation_id: id } });
  const actionsQ = useRows("actions", { eq: { source_type: "machine_validations", source_id: id } });
  const equipment = useRows("equipment", { order: { column: "code" } }).data ?? [];
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [tab, setTab] = React.useState("details");
  const [actionFor, setActionFor] = React.useState<Partial<Action> | null>(null);
  const [role, setRole] = React.useState<string | null>(null);
  const v = q.data;

  React.useEffect(() => {
    if (v) setDraft(toDraft(v));
  }, [v?.id, v?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading || (v && !draft)) return <PageLoading />;
  if (!v || !draft)
    return (
      <NotFound
        what={tr("Machine validation")}
        back={{ to: "/machine-validation", label: tr("Machine validation") }}
      />
    );

  const editable = v.status === "open" && can("records.edit");
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(v));
  const t = v.template;
  const cls = classOf(t, draft.decision);
  const progress = progressOf(t, draft.checks, cls);
  const signoffs = signoffsQ.data ?? [];
  const actions = actionsQ.data ?? [];
  const openActions = actions.filter((a) => a.status !== "closed").length;
  const machine = equipment.find((e) => e.id === draft.equipment_id) ?? null;

  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const save = async (extra?: Partial<MachineValidation>, message = tr("Saved")) => {
    setBusy(true);
    try {
      await update.mutateAsync({ id: v.id, patch: { ...draft, ...extra } });
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File | undefined): Promise<MvFile | null> => {
    if (!file) return null;
    if (file.size > MAX_FILE_BYTES) {
      toast.error(tr("The file is larger than 25 MB."));
      return null;
    }
    const path = await repo.uploadFile(`machine-validation/${v.id}`, file);
    return { path, name: file.name, size: file.size, mime: file.type || null };
  };
  /** Attach a file and save at once, so the file is never left unlinked. */
  const attach = async (file: File | undefined, to: string | null) => {
    setBusy(true);
    try {
      const f = await upload(file);
      if (!f) return;
      const next: Draft =
        to === null
          ? { ...draft, files: [...draft.files, f] }
          : {
              ...draft,
              checks: {
                ...draft.checks,
                [to]: { ...draft.checks[to], files: [...(draft.checks[to]?.files ?? []), f] },
              },
            };
      setDraft(next);
      await update.mutateAsync({ id: v.id, patch: next });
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
        back={{ to: "/machine-validation", label: tr("Machine validation") }}
        eyebrow={<span className="num">{v.number}</span>}
        title={v.title}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={MV_STATUS[v.status].tone}>{MV_STATUS[v.status].label}</StatusPill>
            <Button
              variant="secondary"
              onClick={() =>
                void import("./pdf").then((m) =>
                  m.downloadValidationPdf({ v: { ...v, ...draft }, machine, signoffs, actions }),
                )
              }
            >
              <Download className="size-4" />
              PDF
            </Button>
          </div>
        }
      />
      <DetailLayout
        main={
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-6">
              <TabsTrigger value="details">{tr("Details")}</TabsTrigger>
              <TabsTrigger value="class">
                {tr("Risk class")}
                {cls ? ` ${cls}` : ""}
              </TabsTrigger>
              <TabsTrigger value="checks">
                {tr("Checks")} <span className="num ml-1 text-muted">{progress.percent}%</span>
              </TabsTrigger>
              <TabsTrigger value="actions">
                {tr("Actions")}
                {openActions ? <span className="num ml-1 text-muted">{openActions}</span> : null}
              </TabsTrigger>
              <TabsTrigger value="release">{tr("Release")}</TabsTrigger>
            </TabsList>
            <TabsContent value="details">
              <RoleFilter template={t} value={role} onChange={setRole} />
              <DetailsTab
                role={role}
                v={v}
                draft={draft}
                editable={editable}
                busy={busy}
                machines={equipment}
                onChange={patch}
                onAttach={(f) => void attach(f, null)}
              />
            </TabsContent>
            <TabsContent value="class">
              <RoleFilter template={t} value={role} onChange={setRole} />
              <ClassTab
                role={role}
                template={t}
                decision={draft.decision}
                editable={editable}
                onChange={(decision) => patch({ decision })}
              />
            </TabsContent>
            <TabsContent value="checks">
              <RoleFilter template={t} value={role} onChange={setRole} />
              <ChecksTab
                role={role}
                template={t}
                cls={cls}
                checks={draft.checks}
                machine={machine}
                editable={editable}
                busy={busy}
                onChange={(checks) => patch({ checks })}
                onAttach={(key, f) => void attach(f, key)}
                onAction={(title) =>
                  setActionFor({
                    title,
                    source_type: "machine_validations",
                    source_id: v.id,
                    source_label: v.number,
                  })
                }
              />
            </TabsContent>
            <TabsContent value="actions">
              <ActionsTab
                actions={actions}
                canCreate={can("records.edit")}
                onCreate={() =>
                  setActionFor({
                    source_type: "machine_validations",
                    source_id: v.id,
                    source_label: v.number,
                  })
                }
              />
            </TabsContent>
            <TabsContent value="release">
              <ReleaseTab
                v={v}
                draft={draft}
                signoffs={signoffs}
                openActions={openActions}
                editable={editable}
                canDecide={can("equipment.release")}
                busy={busy}
                onChange={patch}
                onDecide={(status) =>
                  // The database sets decided_by and decided_at itself; demo mode has no database.
                  save(
                    { status, decided_by: me?.full_name ?? null, decided_at: new Date().toISOString() },
                    status === "rejected" ? tr("Decision recorded") : tr("Machine released"),
                  )
                }
              />
            </TabsContent>
            {editable && dirty ? (
              <div className="sticky bottom-3 z-10 mt-8 flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3 shadow-sm">
                <span className="text-[14px] text-muted">{tr("Unsaved changes")}</span>
                <div className="flex gap-2">
                  <Button variant="quiet" disabled={busy} onClick={() => setDraft(toDraft(v))}>
                    {tr("Discard")}
                  </Button>
                  <Button disabled={busy} onClick={() => void save()}>
                    {busy ? tr("Saving…") : tr("Save")}
                  </Button>
                </div>
              </div>
            ) : null}
          </Tabs>
        }
        side={
          <>
            <StatusBlock
              v={v}
              cls={cls}
              template={t}
              progress={progress}
              openActions={openActions}
              signoffs={signoffs}
              onTab={setTab}
            />
            <MachineBlock machine={machine} />
            <SignoffBlock v={v} cls={cls} signoffs={signoffs} />
            <SideBlock title={tr("History")}>
              <AuditTrail table="machine_validations" id={v.id} />
            </SideBlock>
          </>
        }
      />
      <NewActionSheet
        open={actionFor !== null}
        onOpenChange={(o) => !o && setActionFor(null)}
        initial={actionFor ?? undefined}
      />
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

function DetailsTab({
  role,
  v,
  draft,
  editable,
  busy,
  machines,
  onChange,
  onAttach,
}: {
  role: string | null;
  v: MachineValidation;
  draft: Draft;
  editable: boolean;
  busy: boolean;
  machines: Equipment[];
  onChange: (p: Partial<Draft>) => void;
  onAttach: (f: File | undefined) => void;
}) {
  const departments = useListOptions("department");
  const groups = [...new Set(v.template.fields.filter((f) => forRole(f, role)).map((f) => f.group))];
  const setField = (key: string, value: string) => onChange({ fields: { ...draft.fields, [key]: value } });
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={tr("What is being validated")} htmlFor="mv-title" className="sm:col-span-2">
          <Input
            id="mv-title"
            disabled={!editable}
            value={draft.title}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </Field>
        <Field label={tr("Machine")} htmlFor="mv-machine" className="sm:col-span-2">
          <NativeSelect
            id="mv-machine"
            disabled={!editable}
            value={draft.equipment_id ?? ""}
            onChange={(e) => onChange({ equipment_id: e.target.value || null })}
          >
            <option value="">{tr("Choose a machine")}</option>
            {machines
              .filter((m) => m.active || m.id === draft.equipment_id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} {m.name}
                </option>
              ))}
          </NativeSelect>
        </Field>
      </div>
      {groups.map((g) => (
        <Section key={g} title={tr(g)}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {v.template.fields
              .filter((f) => f.group === g && forRole(f, role))
              .map((f) => {
                const id = `mvf-${f.key}`;
                const value = draft.fields[f.key] ?? "";
                const wide = f.type === "textarea";
                return (
                  <Field
                    key={f.key}
                    label={tr(f.label)}
                    htmlFor={id}
                    className={wide ? "sm:col-span-2" : undefined}
                  >
                    {f.type === "textarea" ? (
                      <Textarea
                        id={id}
                        rows={3}
                        disabled={!editable}
                        placeholder={f.placeholder ? tr(f.placeholder) : undefined}
                        value={value}
                        onChange={(e) => setField(f.key, e.target.value)}
                      />
                    ) : f.type === "select" || f.type === "department" ? (
                      <NativeSelect
                        id={id}
                        disabled={!editable}
                        value={value}
                        onChange={(e) => setField(f.key, e.target.value)}
                      >
                        <option value="">-</option>
                        {(f.type === "department"
                          ? departments
                          : (f.options ?? []).map((o) => ({ value: o, label: tr(o) }))
                        ).map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                        {value &&
                        !(
                          f.type === "department" ? departments.map((d) => d.value) : (f.options ?? [])
                        ).includes(value) ? (
                          <option value={value}>{tr(value)}</option>
                        ) : null}
                      </NativeSelect>
                    ) : (
                      <Input
                        id={id}
                        type={f.type === "date" ? "date" : "text"}
                        disabled={!editable}
                        placeholder={f.placeholder ? tr(f.placeholder) : undefined}
                        value={value}
                        onChange={(e) => setField(f.key, e.target.value)}
                      />
                    )}
                    <AssignmentTags template={v.template} part={f} />
                  </Field>
                );
              })}
          </div>
        </Section>
      ))}
      <Section title={tr("Attachments")} aside={tr("Quotation, manual, CE declaration, drawings")}>
        <FileList files={draft.files} />
        {editable ? <AttachButton busy={busy} onFile={onAttach} /> : null}
      </Section>
    </div>
  );
}

function ClassTab({
  role,
  template: t,
  decision,
  editable,
  onChange,
}: {
  role: string | null;
  template: MvTemplate;
  decision: MachineValidation["decision"];
  editable: boolean;
  onChange: (d: MachineValidation["decision"]) => void;
}) {
  const deciding = decidingIndex(t, decision);
  const cls = classOf(t, decision);
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-[62ch] text-[14.5px] text-muted">
        {tr(
          "Answer the questions from the top. The first yes sets the risk class; later questions are then not needed.",
        )}
      </p>
      <ol className="flex flex-col">
        {t.questions.map((q, i) => {
          const skipped = deciding !== -1 && i > deciding;
          if (!forRole(q, role)) return null;
          return (
            <li
              key={q.key}
              className={cn("border-t border-line py-4 first:border-t-0", skipped && "opacity-50")}
            >
              <div className="flex gap-3">
                <span className="num w-6 shrink-0 text-[14px] text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px]">{tr(q.text)}</p>
                  <AssignmentTags template={t} part={q} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Choice
                      value={decision[q.key] === true ? "yes" : decision[q.key] === false ? "no" : null}
                      disabled={!editable}
                      options={[
                        { value: "yes", label: tr("Yes"), tone: "primary" },
                        { value: "no", label: tr("No"), tone: "neutral" },
                      ]}
                      onChange={(val) =>
                        onChange({ ...decision, [q.key]: val === null ? null : val === "yes" })
                      }
                    />
                    <span className="text-[13px] text-muted">
                      {i === deciding
                        ? tr("Sets class {cls}", { cls: q.class })
                        : skipped
                          ? tr("Not needed")
                          : tr("Yes gives class {cls}", { cls: q.class })}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {cls ? (
        <ClassSummary template={t} cls={cls} />
      ) : (
        <p className="rounded-[var(--radius-panel)] border border-dashed border-line-strong px-5 py-4 text-[14px] text-muted">
          {tr("No class yet. Answer at least one question with yes.")}
        </p>
      )}
    </div>
  );
}

function ClassSummary({ template: t, cls }: { template: MvTemplate; cls: MvClass }) {
  const c = t.classes[cls];
  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5">
      <h3 className="font-heading text-[16.5px]">
        {tr(c.label)}: {tr(c.note)}
      </h3>
      <p className="mt-2 text-[14.5px]">{tr(c.why)}</p>
      <h4 className="mt-4 text-[13px] font-semibold text-muted">{tr("Required parts")}</h4>
      <ul className="mt-1 list-disc pl-5 text-[14.5px]">
        {t.groups
          .filter((g) => applies(g, cls))
          .map((g) => (
            <li key={g.key}>{tr(g.title)}</li>
          ))}
      </ul>
      <h4 className="mt-4 text-[13px] font-semibold text-muted">{tr("Cleaning")}</h4>
      <p className="mt-1 text-[14.5px]">{tr(c.cleaning)}</p>
    </div>
  );
}

function ChecksTab({
  role,
  template: t,
  cls,
  checks,
  machine,
  editable,
  busy,
  onChange,
  onAttach,
  onAction,
}: {
  role: string | null;
  template: MvTemplate;
  cls: MvClass | null;
  checks: Record<string, MvCheck>;
  machine: Equipment | null;
  editable: boolean;
  busy: boolean;
  onChange: (c: Record<string, MvCheck>) => void;
  onAttach: (key: string, f: File | undefined) => void;
  onAction: (title: string) => void;
}) {
  const set = (key: string, p: Partial<MvCheck>) => onChange({ ...checks, [key]: { ...checks[key], ...p } });
  const [noting, setNoting] = React.useState<Set<string>>(new Set());
  // Without a class only the groups for every class are shown.
  const shown = t.groups.filter((g) => (cls ? applies(g, cls) : !g.classes));
  const hidden = t.groups.filter((g) => !shown.includes(g));
  return (
    <div className="flex flex-col">
      {!cls ? (
        <p className="mb-6 rounded-[var(--radius-panel)] border border-dashed border-line-strong px-5 py-4 text-[14px] text-muted">
          {tr("Determine the risk class first: it decides which checks are needed.")}
        </p>
      ) : null}
      {shown.map((g) => {
        const n = t.groups.indexOf(g) + 1;
        if (!g.items.some((i) => forRole(i, role))) return null;
        const done = g.items.filter((i) => checks[i.key]?.status).length;
        return (
          <Section key={g.key} title={`${n}. ${tr(g.title)}`} aside={`${done}/${g.items.length}`}>
            {g.notice ? <p className="mb-2 text-[13.5px] text-muted">{tr(g.notice)}</p> : null}
            <ol className="flex flex-col">
              {g.items.map((item, i) => {
                if (!forRole(item, role)) return null;
                const c = checks[item.key] ?? {};
                const showNote = Boolean(c.evidence) || c.status === "nok" || noting.has(item.key);
                return (
                  <li key={item.key} className="border-t border-line py-4 first:border-t-0">
                    <div className="flex gap-3">
                      <span className="num w-8 shrink-0 text-[13.5px] text-muted">
                        {n}.{i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px]">{tr(item.text)}</p>
                        <AssignmentTags template={t} part={item} />
                        {item.key === "release.calibration" && machine ? (
                          <p className="mt-1 text-[13px] text-muted">
                            {machine.next_due_on
                              ? tr("Calibration of {code}: next due {date}.", {
                                  code: machine.code,
                                  date: formatDate(machine.next_due_on),
                                })
                              : tr("{code} has no calibration date in Equipment.", { code: machine.code })}
                          </p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Choice
                            value={c.status ?? null}
                            disabled={!editable}
                            options={[
                              { value: "ok", label: "OK", tone: "good" },
                              { value: "nok", label: "NOK", tone: "bad" },
                              { value: "na", label: tr("N/A"), tone: "neutral" },
                            ]}
                            onChange={(val) =>
                              set(item.key, { status: (val ?? undefined) as MvCheckStatus | undefined })
                            }
                          />
                          {editable ? (
                            <AttachButton busy={busy} compact onFile={(f) => onAttach(item.key, f)} />
                          ) : null}
                          {editable && !showNote ? (
                            <button
                              type="button"
                              className="h-9 px-2 text-[13.5px] text-primary"
                              onClick={() => setNoting((n) => new Set(n).add(item.key))}
                            >
                              {tr("Remark")}
                            </button>
                          ) : null}
                          {c.status === "nok" && editable ? (
                            <Button variant="quiet" size="sm" onClick={() => onAction(tr(item.text))}>
                              {tr("Create action")}
                            </Button>
                          ) : null}
                        </div>
                        {showNote ? (
                          <Input
                            className="mt-2 h-10 text-[14px]"
                            disabled={!editable}
                            autoFocus={noting.has(item.key) && !c.evidence}
                            placeholder={
                              c.status === "nok"
                                ? tr("What is wrong?")
                                : item.required
                                  ? tr("Evidence (required): remark or attachment")
                                  : tr("Evidence or remark")
                            }
                            value={c.evidence ?? ""}
                            onChange={(e) => set(item.key, { evidence: e.target.value })}
                          />
                        ) : null}
                        <FileList files={c.files ?? []} compact />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Section>
        );
      })}
      {cls && hidden.length ? (
        <p className="mt-8 text-[13.5px] text-muted">
          {tr("Not required for {cls}: {groups}.", {
            cls: tr(t.classes[cls].label),
            groups: hidden.map((g) => tr(g.title)).join(", "),
          })}
        </p>
      ) : null}
    </div>
  );
}

function ActionsTab({
  actions,
  canCreate,
  onCreate,
}: {
  actions: Action[];
  canCreate: boolean;
  onCreate: () => void;
}) {
  const { nameOf } = usePeople();
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-[62ch] text-[14.5px] text-muted">
        {tr("Open actions block a plain release. Release under conditions is possible with open actions.")}
      </p>
      {actions.length === 0 ? (
        <EmptyState title={tr("No actions for this validation.")} />
      ) : (
        <RecordList>
          {actions.map((a) => (
            <RecordRow
              key={a.id}
              to="/actions/$id"
              params={{ id: a.id }}
              reference={a.number}
              title={a.title}
              meta={[nameOf(a.owner_id), a.due_date ? formatDate(a.due_date) : null]
                .filter(Boolean)
                .join(" · ")}
              status={ACTION_STATUS[a.status]}
            />
          ))}
        </RecordList>
      )}
      {canCreate ? (
        <div>
          <Button variant="secondary" onClick={onCreate}>
            <Plus className="size-4" />
            {tr("Create action")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const DECISIONS: Exclude<MvStatus, "open">[] = ["released", "conditional", "rejected"];

function blockerText(b: Blocker): string {
  switch (b.kind) {
    case "class":
      return tr("Determine the risk class.");
    case "conclusion":
      return tr("Write the QA conclusion.");
    case "unanswered":
      return trn(b.n, "{n} check is not answered yet.", "{n} checks are not answered yet.");
    case "nok":
      return trn(b.n, "{n} check is NOK.", "{n} checks are NOK.");
    case "open_actions":
      return trn(b.n, "{n} action is still open.", "{n} actions are still open.");
    case "signoffs":
      return tr("Still to sign: {list}.", { list: b.labels.map((l) => tr(l)).join(", ") });
    case "conditions":
      return tr("Describe the conditions.");
    case "required":
      return trn(
        b.labels.length,
        "{n} required question is not filled in: {list}.",
        "{n} required questions are not filled in: {list}.",
        { list: b.labels.map((l) => tr(l)).join(", ") },
      );
  }
}

function ReleaseTab({
  v,
  draft,
  signoffs,
  openActions,
  editable,
  canDecide,
  busy,
  onChange,
  onDecide,
}: {
  v: MachineValidation;
  draft: Draft;
  signoffs: MachineValidationSignoff[];
  openActions: number;
  editable: boolean;
  canDecide: boolean;
  busy: boolean;
  onChange: (p: Partial<Draft>) => void;
  onDecide: (s: Exclude<MvStatus, "open">) => Promise<boolean>;
}) {
  const [decision, setDecision] = React.useState<Exclude<MvStatus, "open">>("released");
  const [confirming, setConfirming] = React.useState(false);
  const blockers = releaseBlockers({ ...draft, template: v.template }, decision, signoffs, openActions);

  if (v.status !== "open") {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <StatusPill tone={MV_STATUS[v.status].tone}>{MV_STATUS[v.status].label}</StatusPill>
          <span className="text-[14px] text-muted">
            {tr("Decided by {name} on {date}.", {
              name: v.decided_by ?? "-",
              date: formatDateTime(v.decided_at),
            })}
          </span>
        </div>
        <ReadOnly label={tr("Date in use")} value={formatDate(v.go_live_on)} />
        <ReadOnly label={tr("QA conclusion")} value={v.qa_conclusion} />
        {v.release_conditions ? <ReadOnly label={tr("Conditions")} value={v.release_conditions} /> : null}
        <ReadOnly label={tr("Valid for products or lines")} value={v.valid_for} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Field label={tr("Decision")}>
        <Choice
          value={decision}
          disabled={!editable}
          options={DECISIONS.map((d) => ({
            value: d,
            label: MV_STATUS[d].label,
            tone: d === "released" ? "good" : d === "conditional" ? "warn" : "bad",
          }))}
          onChange={(val) => {
            if (val) setDecision(val as Exclude<MvStatus, "open">);
            setConfirming(false);
          }}
          required
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={tr("Date in use")} htmlFor="mv-golive">
          <Input
            id="mv-golive"
            type="date"
            disabled={!editable}
            value={draft.go_live_on ?? ""}
            onChange={(e) => onChange({ go_live_on: e.target.value || null })}
          />
        </Field>
        <Field label={tr("Valid for products or lines")} htmlFor="mv-valid">
          <Input
            id="mv-valid"
            disabled={!editable}
            value={draft.valid_for ?? ""}
            onChange={(e) => onChange({ valid_for: e.target.value })}
          />
        </Field>
        <Field label={tr("QA conclusion")} htmlFor="mv-qa" required className="sm:col-span-2">
          <Textarea
            id="mv-qa"
            rows={4}
            disabled={!editable}
            value={draft.qa_conclusion ?? ""}
            onChange={(e) => onChange({ qa_conclusion: e.target.value })}
          />
        </Field>
        {decision === "conditional" ? (
          <Field label={tr("Conditions")} htmlFor="mv-cond" required className="sm:col-span-2">
            <Textarea
              id="mv-cond"
              rows={3}
              disabled={!editable}
              placeholder={tr("What must be done, by when, before the conditions are lifted")}
              value={draft.release_conditions ?? ""}
              onChange={(e) => onChange({ release_conditions: e.target.value })}
            />
          </Field>
        ) : null}
      </div>
      {blockers.length ? (
        <div className="rounded-[var(--radius-panel)] border border-warn/30 bg-warn-tint/40 px-5 py-4">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-warn">
            <TriangleAlert className="size-4" />
            {tr("Not possible yet")}
          </p>
          <ul className="mt-2 list-disc pl-5 text-[14px]">
            {blockers.map((b) => (
              <li key={b.kind}>{blockerText(b)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {editable ? (
        canDecide ? (
          confirming ? (
            <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface px-5 py-4">
              <p className="flex-1 text-[14px]">
                {tr('Record "{decision}"? The dossier is closed after this and cannot be changed.', {
                  decision: MV_STATUS[decision].label,
                })}
              </p>
              <Button variant="quiet" onClick={() => setConfirming(false)}>
                {tr("Cancel")}
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  if (await onDecide(decision)) setConfirming(false);
                }}
              >
                {tr("Confirm")}
              </Button>
            </div>
          ) : (
            <div>
              <Button disabled={blockers.length > 0} onClick={() => setConfirming(true)}>
                {tr("Record decision")}
              </Button>
            </div>
          )
        ) : (
          <p className="text-[14px] text-muted">
            {tr("Only people allowed to release machines can record the decision.")}
          </p>
        )
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Side blocks
// ---------------------------------------------------------------------------

function StatusBlock({
  v,
  cls,
  template: t,
  progress,
  openActions,
  signoffs,
  onTab,
}: {
  v: MachineValidation;
  cls: MvClass | null;
  template: MvTemplate;
  progress: ReturnType<typeof progressOf>;
  openActions: number;
  signoffs: MachineValidationSignoff[];
  onTab: (t: string) => void;
}) {
  const missing = cls ? missingSignoffs(t, cls, signoffs).length : 0;
  const rows: { label: string; value: string; tone?: "bad" | "warn"; tab: string }[] = [
    {
      label: tr("Risk class"),
      value: cls ? `${cls}, ${tr(t.classes[cls].note)}` : tr("not determined"),
      tab: "class",
    },
    { label: tr("Checks answered"), value: `${progress.answered}/${progress.total}`, tab: "checks" },
    { label: "NOK", value: String(progress.nok), tone: progress.nok ? "bad" : undefined, tab: "checks" },
    {
      label: tr("Open actions"),
      value: String(openActions),
      tone: openActions ? "warn" : undefined,
      tab: "actions",
    },
    {
      label: tr("Sign-offs missing"),
      value: String(missing),
      tone: missing ? "warn" : undefined,
      tab: "release",
    },
  ];
  return (
    <SideBlock title={tr("Status")}>
      {v.status === "open" ? (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]" aria-hidden>
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
        </div>
      ) : null}
      <dl className="flex flex-col gap-1.5 text-[14px]">
        {rows.map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => onTab(r.tab)}
            className="flex justify-between gap-3 rounded-[6px] text-left hover:text-primary"
          >
            <dt className="text-muted">{r.label}</dt>
            <dd className={cn("num", r.tone === "bad" && "text-bad", r.tone === "warn" && "text-warn")}>
              {r.value}
            </dd>
          </button>
        ))}
      </dl>
    </SideBlock>
  );
}

function MachineBlock({ machine }: { machine: Equipment | null }) {
  return (
    <SideBlock title={tr("Machine")}>
      {machine ? (
        <div className="text-[14px]">
          <Link
            to="/equipment/$id"
            params={{ id: machine.id }}
            className="text-primary underline-offset-4 hover:underline"
          >
            <span className="num">{machine.code}</span> {machine.name}
          </Link>
          <p className="mt-1 text-muted">
            {[machine.location, machine.active ? tr("In use") : tr("Not in use")].filter(Boolean).join(" · ")}
          </p>
        </div>
      ) : (
        <p className="text-[14px] text-muted">{tr("No machine linked.")}</p>
      )}
    </SideBlock>
  );
}

function SignoffBlock({
  v,
  cls,
  signoffs,
}: {
  v: MachineValidation;
  cls: MvClass | null;
  signoffs: MachineValidationSignoff[];
}) {
  const { can, me, actor } = useReadySession();
  const { insert, remove } = useTable("machine_validation_signoffs");
  const [busy, setBusy] = React.useState<string | null>(null);
  const open = v.status === "open";
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  return (
    <SideBlock title={tr("Sign-offs")}>
      <ul className="flex flex-col gap-3 text-[14px]">
        {v.template.signoffs.map((s) => {
          const signed = signoffs.find((x) => x.discipline === s.key);
          const required = applies(s, cls);
          const mine = signed && me && signed.person_id === me.id;
          return (
            <li key={s.key} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {tr(s.label)}
                  {!required ? <span className="ml-1 font-normal text-muted">({tr("optional")})</span> : null}
                </p>
                {signed ? (
                  <p className="text-muted">
                    <Check className="mr-1 inline size-3.5 text-good" />
                    {signed.person_name}, {formatDateTime(signed.signed_at)}
                  </p>
                ) : (
                  <p className="text-muted">{tr("Not signed")}</p>
                )}
              </div>
              {open && can("records.edit") ? (
                signed ? (
                  mine ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      disabled={busy === s.key}
                      onClick={() =>
                        void run(s.key, () => remove.mutateAsync(signed.id), tr("Sign-off withdrawn"))
                      }
                    >
                      {tr("Withdraw")}
                    </Button>
                  ) : null
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy === s.key || !me}
                    onClick={() =>
                      void run(
                        s.key,
                        () =>
                          insert.mutateAsync({
                            validation_id: v.id,
                            discipline: s.key,
                            person_id: me?.id ?? null,
                            person_name: me?.full_name ?? actor.name,
                            signed_at: new Date().toISOString(),
                          }),
                        tr("Signed"),
                      )
                    }
                  >
                    {tr("Sign")}
                  </Button>
                )
              ) : null}
            </li>
          );
        })}
      </ul>
      {open ? (
        <p className="mt-3 text-[13px] text-muted">
          {tr("You sign in your own name. Only you can withdraw your sign-off.")}
        </p>
      ) : null}
    </SideBlock>
  );
}

// ---------------------------------------------------------------------------
// Equipment page: validations of one machine
// ---------------------------------------------------------------------------

export function EquipmentValidations({ equipmentId }: { equipmentId: string }) {
  const { can, organization } = useReadySession();
  const q = useRows("machine_validations", { eq: { equipment_id: equipmentId } });
  const [creating, setCreating] = React.useState(false);
  if (organization?.modules.machine_validation === false) return null;
  const rows = [...(q.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!rows.length && !can("records.edit")) return null;
  return (
    <Section
      title={tr("Machine validation")}
      aside={
        can("records.edit") ? (
          <button type="button" className="text-primary hover:underline" onClick={() => setCreating(true)}>
            {tr("New validation")}
          </button>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <p className="text-[14px] text-muted">{tr("No validation for this machine yet.")}</p>
      ) : (
        <RecordList>
          {rows.map((r) => (
            <RecordRow
              key={r.id}
              to="/machine-validation/$id"
              params={{ id: r.id }}
              reference={r.number}
              title={r.title}
              status={MV_STATUS[r.status]}
            />
          ))}
        </RecordList>
      )}
      <NewValidationSheet open={creating} onOpenChange={setCreating} equipmentId={equipmentId} />
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Small parts
// ---------------------------------------------------------------------------

type ChoiceTone = "good" | "bad" | "warn" | "neutral" | "primary";
const CHOICE_ON: Record<ChoiceTone, string> = {
  good: "border-good bg-good-tint text-good",
  bad: "border-bad bg-bad-tint text-bad",
  warn: "border-warn bg-warn-tint text-warn",
  neutral: "border-foreground/40 bg-foreground/[0.07] text-foreground",
  primary: "border-primary bg-primary-tint text-primary",
};

/** A row of toggle buttons; clicking the chosen one again clears it (unless required). */
function Choice({
  value,
  options,
  onChange,
  disabled,
  required,
}: {
  value: string | null;
  options: { value: string; label: string; tone: ChoiceTone }[];
  onChange: (v: string | null) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1.5" role="group">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on && !required ? null : o.value)}
            className={cn(
              "h-9 min-w-12 rounded-[var(--radius-control)] border px-3 text-[13.5px] font-semibold transition-colors disabled:cursor-not-allowed",
              on ? CHOICE_ON[o.tone] : "border-line-strong bg-surface text-muted hover:text-foreground",
              disabled && !on && "opacity-60",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function AttachButton({
  busy,
  compact,
  onFile,
}: {
  busy: boolean;
  compact?: boolean;
  onFile: (f: File | undefined) => void;
}) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 text-primary",
        compact ? "h-9 px-2 text-[13.5px]" : "mt-3 text-[14px]",
        busy && "pointer-events-none opacity-50",
      )}
    >
      <Paperclip className="size-4" />
      {busy ? tr("Saving…") : compact ? tr("Attachment") : tr("Add attachment")}
      <input
        type="file"
        accept={ACCEPTED_FILES}
        className="hidden"
        disabled={busy}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

function FileList({ files, compact }: { files: MvFile[]; compact?: boolean }) {
  const { repo } = useReadySession();
  if (!files.length)
    return compact ? null : <p className="text-[14px] text-muted">{tr("No attachment yet.")}</p>;
  return (
    <ul className={cn("flex flex-col gap-1", compact ? "mt-2" : "")}>
      {files.map((f) => (
        <li key={f.path}>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-[13.5px] text-primary hover:underline"
            onClick={() =>
              void repo
                .fileUrl(f.path)
                .then((url) => window.open(url, "_blank", "noopener"))
                .catch((e: unknown) => toast.error(e instanceof Error ? e.message : String(e)))
            }
          >
            <FileText className="size-3.5" />
            {f.name}
            <span className="text-muted">{formatBytes(f.size)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ReadOnly({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-0.5 whitespace-pre-line text-[15px]">{value || "-"}</p>
    </div>
  );
}
