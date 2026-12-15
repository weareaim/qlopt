import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Page, PageHeader, Section, Panel, Loading } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { addDayOff, deleteDayOff, getPlanning, saveHours } from "@/data/planning-api";
import { formatMinutes, shortDate, TRIGGERS, type PlanUser, type Template } from "@/domain/planning";
import { useAction } from "@/modules/crm/hooks";
import { useDaysOff, useTemplates, useToday } from "@/modules/planning/hooks";
import { TemplateSheet } from "@/modules/planning/workflow-sheets";

export const Route = createFileRoute("/instellingen")({ component: Settings });

const DAYS = ["ma", "di", "wo", "do", "vr"];

function Settings() {
  const today = useToday();
  // Rooster komt mee met de planning (gebruikers met uren).
  const q = useQuery({ queryKey: ["planning", today, today], queryFn: () => getPlanning({ data: { from: today, to: today } }) });
  const templates = useTemplates();
  const [editing, setEditing] = React.useState<Template | "new" | null>(null);

  return (
    <Page>
      <PageHeader title="Instellingen" description="Rooster, vrije dagen en workflows. Geldt voor jullie drieën." />

      <Section title="Rooster" description="Uren per weekdag die je aan Qlopt werkt. Bepaalt of je dag en week passen.">
        {q.isPending ? <Loading /> : <Panel><div className="divide-y divide-line">{q.data?.users.map((u) => <HoursRow key={u.id} user={u} />)}</div></Panel>}
      </Section>

      <Section title="Vrije dagen">
        <DaysOff users={q.data?.users ?? []} />
      </Section>

      <Section
        title="Workflows"
        description="Vaste reeksen taken. De funnel stelt ze voor bij de gekozen status."
        aside={
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
            <Plus /> Nieuwe workflow
          </Button>
        }
      >
        {templates.isPending ? (
          <Loading />
        ) : (
          <Panel>
            <ul>
              {(templates.data ?? []).map((t) => (
                <li key={t.id} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => setEditing(t)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-primary-tint/30">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{t.name}</div>
                      <div className="num text-[13px] text-muted">
                        {t.steps.length} stappen · {t.internal_days} dagen ·{" "}
                        {formatMinutes(t.steps.reduce((s, x) => s + (x.estimate_minutes ?? 0), 0))} · {TRIGGERS[t.trigger]}
                      </div>
                    </div>
                    {t.active ? null : <StatusPill tone="neutral">Uit</StatusPill>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </Section>

      <TemplateSheet open={editing != null} onOpenChange={(o) => !o && setEditing(null)} template={editing === "new" ? null : editing} />
    </Page>
  );
}

function HoursRow({ user }: { user: PlanUser }) {
  const [hours, setHours] = React.useState(user.hours.map((h) => String(h).replace(".", ",")));
  React.useEffect(() => setHours(user.hours.map((h) => String(h).replace(".", ","))), [user.hours]);
  const parsed = hours.map((h) => Number(h.replace(",", ".") || 0));
  const invalid = parsed.some((h) => Number.isNaN(h) || h < 0 || h > 24);
  const dirty = parsed.some((h, i) => h !== user.hours[i]);
  const save = useAction(() => saveHours({ data: { user_id: user.id, hours: parsed } }), `Rooster ${user.initials} opgeslagen`);
  const total = parsed.reduce((s, h) => s + (Number.isNaN(h) ? 0 : h), 0);
  return (
    <form
      className="flex flex-wrap items-end gap-3 px-5 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <div className="w-32">
        <div className="font-semibold">{user.name}</div>
        <div className="num text-[13px] text-muted">{String(total).replace(".", ",")} u per week</div>
      </div>
      {DAYS.map((d, i) => (
        <Field key={d} label={d} htmlFor={`h-${user.id}-${i}`} className="w-16">
          <Input
            id={`h-${user.id}-${i}`}
            inputMode="decimal"
            value={hours[i]}
            onChange={(e) => setHours((all) => all.map((h, j) => (j === i ? e.target.value : h)))}
          />
        </Field>
      ))}
      <Button type="submit" size="sm" disabled={!dirty || invalid || save.isPending}>
        Opslaan
      </Button>
    </form>
  );
}

function DaysOff({ users }: { users: PlanUser[] }) {
  const list = useDaysOff().data ?? [];
  const today = useToday();
  const [who, setWho] = React.useState("");
  const [from, setFrom] = React.useState(today);
  const [to, setTo] = React.useState(today);
  const [note, setNote] = React.useState("");
  const add = useAction(() => addDayOff({ data: { user_id: who || users[0].id, from, to, note } }), "Vrije dagen opgeslagen");
  const remove = useAction((id: string) => deleteDayOff({ data: { id } }));
  return (
    <div className="flex flex-col gap-4">
      <form
        className="grid gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-4 md:grid-cols-[140px_150px_150px_1fr_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(undefined);
        }}
      >
        <Field label="Wie" htmlFor="o-who">
          <NativeSelect id="o-who" value={who || users[0]?.id || ""} onChange={(e) => setWho(e.target.value)}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Van" htmlFor="o-from">
          <Input id="o-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} />
        </Field>
        <Field label="Tot en met" htmlFor="o-to">
          <Input id="o-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Notitie" htmlFor="o-note">
          <Input id="o-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bijv. vakantie" />
        </Field>
        <Button type="submit" disabled={!users.length || to < from || add.isPending}>
          Toevoegen
        </Button>
      </form>
      {list.length ? (
        <ul className="flex flex-wrap gap-2">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-1 rounded-full border border-line bg-surface py-1 pl-3 pr-1 text-[13.5px]">
              <span className="font-semibold">{users.find((u) => u.id === d.user_id)?.initials}</span>
              <span>{shortDate(d.date)}</span>
              {d.note ? <span className="text-muted">· {d.note}</span> : null}
              <button type="button" aria-label="Vrije dag verwijderen" onClick={() => remove.mutate(d.id)} className="flex size-8 items-center justify-center rounded-full text-muted hover:text-bad">
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
