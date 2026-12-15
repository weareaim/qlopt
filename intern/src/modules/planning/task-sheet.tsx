import * as React from "react";
import { Play } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { assignTask, deleteTask, saveTask } from "@/data/planning-api";
import { addDays, daysBetween, formatMinutes, parseMinutes, shortDate, type Priority, type Task } from "@/domain/planning";
import { useMe, useUsers } from "@/app/session";
import { useAction, useCompanies } from "@/modules/crm/hooks";
import { CompanyPicker } from "./company-picker";
import { useCompanyWork, useTemplates, useToday } from "./hooks";
import { StartWorkflowSheet } from "./workflow-sheets";

/**
 * Nieuwe taak in vier stappen (klant, wat, wie en wanneer, deadline en prioriteit), of een taak bewerken.
 * Bij een klant toont stap 2 eerst het werk dat er al ligt: poolwerk om op te pakken en workflows om te starten.
 */
export function TaskSheet({
  open,
  onOpenChange,
  task,
  companyId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  companyId?: string | null;
}) {
  const me = useMe().data?.user;
  const users = useUsers().data ?? [];
  const companies = useCompanies().data ?? [];
  const today = useToday();
  const [form, setForm] = React.useState(() => blank(companyId ?? null));
  const [startTemplate, setStartTemplate] = React.useState<string | null>(null);

  function blank(company: string | null) {
    return {
      company_id: company,
      title: "",
      assignee_id: "" as string, // "" = nog niet gekozen, "pool" = pool
      planned_on: "",
      days: "7",
      priority: "normaal" as Priority,
      estimate: "",
      notes: "",
    };
  }

  React.useEffect(() => {
    if (!open) return;
    setForm(
      task
        ? {
            company_id: task.company_id,
            title: task.title,
            assignee_id: task.assignee_id ?? "pool",
            planned_on: task.planned_on ?? "",
            days: task.deadline ? String(daysBetween(today, task.deadline)) : "",
            priority: task.priority,
            estimate: task.estimate_minutes == null ? "" : String(task.estimate_minutes),
            notes: task.notes ?? "",
          }
        : blank(companyId ?? null),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  // Standaard uitvoerder: eigenaar van de klant, anders jijzelf.
  const company = companies.find((c) => c.id === form.company_id);
  const defaultAssignee = company ? (company.owner_id ?? "pool") : (me?.id ?? "pool");
  const assignee = form.assignee_id || defaultAssignee;

  const daysNum = form.days.trim() === "" ? null : Number(form.days);
  const deadline = daysNum == null || Number.isNaN(daysNum) ? null : addDays(today, Math.max(0, Math.round(daysNum)));
  const estimate = parseMinutes(form.estimate);

  const save = useAction(
    () =>
      saveTask({
        data: {
          id: task?.id,
          title: form.title,
          notes: form.notes,
          company_id: form.company_id,
          deal_id: task?.deal_id ?? null,
          assignee_id: assignee === "pool" ? null : assignee,
          planned_on: form.planned_on || null,
          deadline,
          priority: form.priority,
          estimate_minutes: estimate,
        },
      }),
    task ? "Taak opgeslagen" : "Taak toegevoegd",
  );
  const remove = useAction(() => deleteTask({ data: { id: task!.id } }), "Taak verwijderd");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
  }

  const estimateInvalid = form.estimate.trim() !== "" && estimate == null;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={task ? "Taak bewerken" : "Nieuwe taak"}
        description={task?.run_name ? `${task.company_name} · ${task.run_name}` : undefined}
        footer={
          <>
            {task ? (
              <Button
                variant="danger"
                className="md:mr-auto"
                disabled={remove.isPending}
                onClick={async () => {
                  if (await remove.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
                }}
              >
                Verwijderen
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button
              type="submit"
              form="task-form"
              disabled={save.isPending || !form.title.trim() || estimateInvalid}
            >
              Opslaan
            </Button>
          </>
        }
      >
        <form id="task-form" onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <Step n={1} title="Klant">
            {task?.run_id ? (
              <p className="text-[14.5px] font-semibold">{task.company_name}</p>
            ) : (
              <CompanyPicker
                id="t-company"
                value={form.company_id}
                onChange={(v) => setForm((f) => ({ ...f, company_id: v, assignee_id: "" }))}
                autoFocus={!task && !companyId}
              />
            )}
          </Step>

          <Step n={2} title="Wat moet er gebeuren">
            {!task && form.company_id ? (
              <ExistingWork companyId={form.company_id} onStart={setStartTemplate} onPicked={() => onOpenChange(false)} />
            ) : null}
            <Input
              id="t-title"
              aria-label="Wat moet er gebeuren"
              placeholder={form.company_id ? "Of een losse taak, bijv. offerte nabellen" : "Bijv. ISO 27001 beleid opzetten"}
              value={form.title}
              onChange={set("title")}
              autoFocus={Boolean(task) || Boolean(companyId)}
            />
          </Step>

          <Step n={3} title="Wie en wanneer">
            <Segmented
              label="Uitvoerder"
              value={assignee}
              onChange={(v) => setForm((f) => ({ ...f, assignee_id: v }))}
              options={[
                { value: "pool", label: "Pool" },
                ...users.map((u) => ({ value: u.id, label: u.initials, title: u.name })),
              ]}
            />
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label="Geplande dag" htmlFor="t-planned" className="w-44">
                <Input id="t-planned" type="date" value={form.planned_on} onChange={set("planned_on")} />
              </Field>
              {me ? (
                <Button
                  variant="secondary"
                  onClick={() => setForm((f) => ({ ...f, assignee_id: me.id, planned_on: today }))}
                >
                  Pak zelf op, vandaag
                </Button>
              ) : null}
            </div>
          </Step>

          <Step n={4} title="Deadline en prioriteit">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Deadline over" htmlFor="t-days" className="w-32">
                <Input id="t-days" inputMode="numeric" value={form.days} onChange={set("days")} />
              </Field>
              <p className="pb-3 text-[14px] text-muted">
                {deadline ? `dagen, op ${shortDate(deadline)}` : "Geen deadline"}
              </p>
            </div>
            <div className="mt-3">
              <Segmented
                label="Prioriteit"
                value={form.priority}
                onChange={(v) => setForm((f) => ({ ...f, priority: v as Priority }))}
                options={[
                  { value: "laag", label: "Laag" },
                  { value: "normaal", label: "Normaal" },
                  { value: "hoog", label: "Hoog" },
                ]}
              />
            </div>
            <Field
              label="Inschatting"
              htmlFor="t-est"
              className="mt-3 w-44"
              hint={estimate != null ? formatMinutes(estimate) : "Minuten, of uren als 1,5"}
              error={estimateInvalid ? "Niet te lezen. Bijv. 30 of 1,5." : undefined}
            >
              <Input id="t-est" value={form.estimate} onChange={set("estimate")} placeholder="30" />
            </Field>
          </Step>

          <Field label="Notities" htmlFor="t-notes">
            <Textarea id="t-notes" value={form.notes} onChange={set("notes")} className="min-h-20" />
          </Field>
        </form>
      </Sheet>
      <StartWorkflowSheet
        open={startTemplate != null}
        onOpenChange={(o) => {
          if (!o) setStartTemplate(null);
        }}
        companyId={form.company_id}
        templateId={startTemplate}
        onStarted={() => {
          setStartTemplate(null);
          onOpenChange(false);
        }}
      />
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
        <span className="num flex size-6 items-center justify-center rounded-full bg-primary-tint text-[12.5px] text-primary">
          {n}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

export function Segmented({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; title?: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-[var(--radius-control)] border border-line-strong bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 min-w-11 rounded-[8px] px-3.5 text-[14px] font-semibold",
            value === o.value ? "bg-primary text-on-accent" : "text-muted hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Wat er al ligt bij de klant: poolwerk (Pak op) en workflows om te starten. */
function ExistingWork({
  companyId,
  onStart,
  onPicked,
}: {
  companyId: string;
  onStart: (templateId: string) => void;
  onPicked: () => void;
}) {
  const work = useCompanyWork(companyId).data;
  const templates = (useTemplates().data ?? []).filter((t) => t.active);
  const me = useMe().data?.user;
  const today = useToday();
  const pick = useAction(
    (id: string) => assignTask({ data: { id, assignee_id: me!.id, planned_on: today } }),
    "Opgepakt",
  );
  const pool = (work?.tasks ?? []).filter((t) => t.status === "open" && !t.assignee_id);
  const running = new Set((work?.runs ?? []).filter((r) => r.status === "open" || r.status === "wacht_op_klant").map((r) => r.template_id));

  if (!work) return null;
  return (
    <div className="mb-3 flex flex-col gap-2">
      {pool.map((t) => (
        <div key={t.id} className="flex items-center gap-3 rounded-[10px] border border-dashed border-line-strong px-3 py-2">
          <div className="min-w-0 flex-1 text-[14px]">
            <div className="truncate font-semibold">{t.title}</div>
            <div className="text-[12.5px] text-muted">In de pool{t.run_name ? ` · ${t.run_name}` : ""}</div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={pick.isPending}
            onClick={async () => {
              if (await pick.mutateAsync(t.id).catch(() => null)) onPicked();
            }}
          >
            Pak op
          </Button>
        </div>
      ))}
      {templates
        .filter((t) => !running.has(t.id))
        .map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onStart(t.id)}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-line px-3 py-2 text-left text-[14px] hover:bg-primary-tint/40"
          >
            <Play className="size-4 text-primary" />
            <span>
              Start workflow <span className="font-semibold">{t.name}</span>
            </span>
          </button>
        ))}
    </div>
  );
}
