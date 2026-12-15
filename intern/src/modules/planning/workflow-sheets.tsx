import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { saveTemplate, startWorkflow, suggestWorkflows } from "@/data/planning-api";
import {
  addDays,
  formatMinutes,
  parseMinutes,
  shortDate,
  stepDeadline,
  TRIGGERS,
  type Template,
  type Trigger,
} from "@/domain/planning";
import { useUsers } from "@/app/session";
import { errorMessage, useAction, useRefresh } from "@/modules/crm/hooks";
import { CompanyPicker } from "./company-picker";
import { useTemplates, useToday } from "./hooks";

/** Eén workflow starten voor een klant, met deadline en optioneel een uiterste datum. */
export function StartWorkflowSheet({
  open,
  onOpenChange,
  companyId,
  templateId,
  dealId,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId?: string | null;
  templateId?: string | null;
  dealId?: string | null;
  onStarted?: () => void;
}) {
  const templates = (useTemplates().data ?? []).filter((t) => t.active);
  const today = useToday();
  const [tid, setTid] = React.useState("");
  const [company, setCompany] = React.useState<string | null>(null);
  const [deadline, setDeadline] = React.useState("");
  const [hard, setHard] = React.useState("");
  const tpl = templates.find((t) => t.id === tid);

  React.useEffect(() => {
    if (!open) return;
    const first = templateId ?? templates[0]?.id ?? "";
    setTid(first);
    setCompany(companyId ?? null);
    const t = templates.find((x) => x.id === first);
    setDeadline(t ? addDays(today, t.internal_days) : "");
    setHard("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, templateId, companyId]);

  const start = useAction(
    () =>
      startWorkflow({
        data: { template_id: tid, company_id: company!, deal_id: dealId ?? null, deadline, hard_deadline: hard || null },
      }),
    tpl ? `${tpl.name} gestart` : "Workflow gestart",
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Workflow starten"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button
            disabled={!tid || !company || !deadline || deadline < today || start.isPending}
            onClick={async () => {
              if (await start.mutateAsync(undefined).catch(() => null)) {
                onOpenChange(false);
                onStarted?.();
              }
            }}
          >
            Starten
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {companyId ? null : (
          <Field label="Klant" htmlFor="w-company" required>
            <CompanyPicker id="w-company" value={company} onChange={setCompany} />
          </Field>
        )}
        <Field label="Workflow" htmlFor="w-template">
          <NativeSelect
            id="w-template"
            value={tid}
            onChange={(e) => {
              setTid(e.target.value);
              const t = templates.find((x) => x.id === e.target.value);
              if (t) setDeadline(addDays(today, t.internal_days));
            }}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Deadline" htmlFor="w-deadline" hint="Interne deadline van de hele workflow">
            <Input id="w-deadline" type="date" value={deadline} min={today} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
          <Field label="Uiterste datum" htmlFor="w-hard" hint="Optioneel, bijv. afgesproken livegang">
            <Input id="w-hard" type="date" value={hard} onChange={(e) => setHard(e.target.value)} />
          </Field>
        </div>
        {tpl && deadline ? (
          <div>
            <p className="mb-2 text-[13.5px] font-semibold">Taken die worden aangemaakt</p>
            <ol className="flex flex-col gap-1 text-[14px]">
              {tpl.steps.map((s) => (
                <li key={s.position} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                  <span>
                    {s.position}. {s.title}
                  </span>
                  <span className="num shrink-0 text-muted">{shortDate(stepDeadline(today, deadline, s, tpl.step_deadlines))}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

/** Na een statuswissel in de funnel: voorgestelde workflows, standaard aangevinkt. */
export function SuggestWorkflowsSheet({
  open,
  onOpenChange,
  suggestion,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestion: { companyId: string; companyName: string; dealId: string; stageLabel: string; templates: { id: string; name: string; internal_days: number }[] } | null;
}) {
  const [checked, setChecked] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const refresh = useRefresh();
  React.useEffect(() => {
    if (open && suggestion) setChecked(new Set(suggestion.templates.map((t) => t.id)));
  }, [open, suggestion]);
  if (!suggestion) return null;

  async function start() {
    setBusy(true);
    try {
      for (const id of checked)
        await startWorkflow({ data: { template_id: id, company_id: suggestion!.companyId, deal_id: suggestion!.dealId } });
      if (checked.size) toast.success(checked.size === 1 ? "Workflow gestart" : `${checked.size} workflows gestart`);
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${suggestion.companyName} naar ${suggestion.stageLabel}`}
      description="Workflow starten? De taken komen bij de eigenaar van de klant."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Overslaan
          </Button>
          <Button disabled={busy || checked.size === 0} onClick={start}>
            Starten
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {suggestion.templates.map((t) => (
          <label key={t.id} className="flex min-h-11 items-center gap-3 rounded-[10px] border border-line px-3.5 text-[14.5px]">
            <input
              type="checkbox"
              className="size-5 accent-[var(--petrol)]"
              checked={checked.has(t.id)}
              onChange={(e) =>
                setChecked((s) => {
                  const n = new Set(s);
                  if (e.target.checked) n.add(t.id);
                  else n.delete(t.id);
                  return n;
                })
              }
            />
            <span className="flex-1 font-semibold">{t.name}</span>
            <span className="text-[13px] text-muted">{t.internal_days} dagen</span>
          </label>
        ))}
      </div>
    </Sheet>
  );
}

type StepForm = { title: string; days: string; estimate: string; assign_to: string };

/** Workflowsjabloon bewerken: naam, wanneer voorstellen, doorlooptijd en stappen. */
export function TemplateSheet({
  open,
  onOpenChange,
  template,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: Template | null;
}) {
  const users = useUsers().data ?? [];
  const [name, setName] = React.useState("");
  const [trigger, setTrigger] = React.useState<Trigger>("handmatig");
  const [days, setDays] = React.useState("30");
  const [stepDeadlines, setStepDeadlines] = React.useState(true);
  const [active, setActive] = React.useState(true);
  const [steps, setSteps] = React.useState<StepForm[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setName(template?.name ?? "");
    setTrigger(template?.trigger ?? "handmatig");
    setDays(String(template?.internal_days ?? 30));
    setStepDeadlines(template?.step_deadlines ?? true);
    setActive(template?.active ?? true);
    setSteps(
      template?.steps.map((s) => ({
        title: s.title,
        days: String(s.days_after_start),
        estimate: s.estimate_minutes == null ? "" : String(s.estimate_minutes),
        assign_to: s.assign_to,
      })) ?? [{ title: "", days: "0", estimate: "", assign_to: "eigenaar" }],
    );
  }, [open, template]);

  const save = useAction(
    () =>
      saveTemplate({
        data: {
          id: template?.id,
          name,
          trigger,
          internal_days: Number(days),
          step_deadlines: stepDeadlines,
          active,
          steps: steps.map((s) => ({
            title: s.title,
            days_after_start: Math.max(0, Math.round(Number(s.days) || 0)),
            estimate_minutes: parseMinutes(s.estimate),
            assign_to: s.assign_to,
          })),
        },
      }),
    "Workflow opgeslagen",
  );

  const update = (i: number, patch: Partial<StepForm>) => setSteps((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: number) =>
    setSteps((all) => {
      const n = [...all];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  const daysInvalid = !(Number(days) >= 1 && Number(days) <= 365);
  const total = steps.reduce((sum, s) => sum + (parseMinutes(s.estimate) ?? 0), 0);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={template ? "Workflow bewerken" : "Nieuwe workflow"}
      description="Lopende workflows houden hun eigen taken; wijzigingen gelden voor nieuwe starts."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Annuleren
          </Button>
          <Button
            disabled={save.isPending || !name.trim() || daysInvalid || steps.some((s) => !s.title.trim()) || !steps.length}
            onClick={async () => {
              if (await save.mutateAsync(undefined).catch(() => null)) onOpenChange(false);
            }}
          >
            Opslaan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Naam" htmlFor="tp-name" required>
          <Input id="tp-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Voorstellen" htmlFor="tp-trigger">
            <NativeSelect id="tp-trigger" value={trigger} onChange={(e) => setTrigger(e.target.value as Trigger)}>
              {(Object.keys(TRIGGERS) as Trigger[]).map((k) => (
                <option key={k} value={k}>
                  {TRIGGERS[k]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Doorlooptijd (dagen)" htmlFor="tp-days" error={daysInvalid ? "Tussen 1 en 365." : undefined}>
            <Input id="tp-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2.5 text-[14.5px]">
          <input type="checkbox" className="size-4 accent-[var(--petrol)]" checked={stepDeadlines} onChange={(e) => setStepDeadlines(e.target.checked)} />
          Eigen deadline per stap (uit: alle stappen krijgen de deadline van de workflow)
        </label>
        <label className="flex items-center gap-2.5 text-[14.5px]">
          <input type="checkbox" className="size-4 accent-[var(--petrol)]" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Actief
        </label>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <p className="text-[14px] font-semibold">Stappen</p>
            <p className="num text-[13px] text-muted">{total ? `Samen ${formatMinutes(total)}` : ""}</p>
          </div>
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i} className="rounded-[10px] border border-line p-3">
                <div className="flex items-center gap-2">
                  <span className="num w-5 text-[13px] text-muted">{i + 1}.</span>
                  <Input aria-label={`Stap ${i + 1}`} value={s.title} onChange={(e) => update(i, { title: e.target.value })} placeholder="Wat moet er gebeuren" />
                  <IconButton label="Omhoog" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </IconButton>
                  <IconButton label="Omlaag" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </IconButton>
                  <IconButton label="Stap verwijderen" disabled={steps.length === 1} onClick={() => setSteps((all) => all.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 pl-7">
                  <Field label="Dag na start" htmlFor={`st-d-${i}`}>
                    <Input id={`st-d-${i}`} inputMode="numeric" value={s.days} onChange={(e) => update(i, { days: e.target.value })} />
                  </Field>
                  <Field label="Inschatting" htmlFor={`st-e-${i}`}>
                    <Input id={`st-e-${i}`} value={s.estimate} onChange={(e) => update(i, { estimate: e.target.value })} placeholder="min" />
                  </Field>
                  <Field label="Wie" htmlFor={`st-a-${i}`}>
                    <NativeSelect id={`st-a-${i}`} value={s.assign_to} onChange={(e) => update(i, { assign_to: e.target.value })}>
                      <option value="eigenaar">Eigenaar klant</option>
                      <option value="pool">Pool</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.initials}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
              </li>
            ))}
          </ol>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => setSteps((all) => [...all, { title: "", days: all.at(-1)?.days ?? "0", estimate: "", assign_to: "eigenaar" }])}
          >
            <Plus /> Stap toevoegen
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-primary-tint hover:text-foreground disabled:opacity-30"
    >
      {children}
    </button>
  );
}

type Suggestion = React.ComponentProps<typeof SuggestWorkflowsSheet>["suggestion"];
const STAGE_LABEL: Record<string, string> = { offerte: "Offerte", deal: "Deal" };

/** Vraagt na een statuswissel of de bijbehorende workflows moeten starten. */
export function useWorkflowSuggestion() {
  const [suggestion, setSuggestion] = React.useState<Suggestion>(null);
  const suggest = React.useCallback(
    async (deal: { dealId: string; companyId: string; companyName: string; stage: string }) => {
      if (deal.stage !== "offerte" && deal.stage !== "deal") return;
      try {
        const templates = await suggestWorkflows({ data: { deal_id: deal.dealId, stage: deal.stage } });
        if (templates.length) setSuggestion({ ...deal, stageLabel: STAGE_LABEL[deal.stage], templates });
      } catch {
        /* voorstel is een extraatje; een fout hier blokkeert niets */
      }
    },
    [],
  );
  const sheet = (
    <SuggestWorkflowsSheet open={suggestion != null} onOpenChange={(o) => !o && setSuggestion(null)} suggestion={suggestion} />
  );
  return { suggest, sheet };
}
