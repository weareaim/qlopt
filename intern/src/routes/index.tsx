import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Sparkles } from "lucide-react";
import { Page, Loading } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  capacity,
  dayLoad,
  daysBetween,
  fitsInDay,
  formatMinutes,
  parseDay,
  shortDate,
  statusSentence,
  todayTasks,
  weekAdvice,
  weekNumber,
  weekStart,
  workWeek,
  type Task,
} from "@/domain/planning";
import { useMe } from "@/app/session";
import { assignTask } from "@/data/planning-api";
import { useAction } from "@/modules/crm/hooks";
import { usePlanning, useToday } from "@/modules/planning/hooks";
import { TaskList } from "@/modules/planning/task-list";
import { TaskSheet } from "@/modules/planning/task-sheet";
import { ImportSheet } from "@/modules/planning/import-sheet";

export const Route = createFileRoute("/")({ component: MyPlanning });

function greeting(hour: number) {
  if (hour < 12) return "Goedemorgen";
  if (hour < 18) return "Goedemiddag";
  return "Goedenavond";
}

function MyPlanning() {
  const me = useMe().data?.user;
  const today = useToday();
  const monday = weekStart(today);
  const week = workWeek(monday);
  const q = usePlanning(monday, week[4] < today ? today : week[4]);
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [importing, setImporting] = React.useState(false);

  if (!me) return null;
  const data = q.data;
  const user = data?.users.find((u) => u.id === me.id);
  const tasks = data?.tasks ?? [];
  const daysOff = data?.daysOff ?? [];

  const cap = user ? capacity(user, today, daysOff) : 0;
  const load = dayLoad(tasks, me.id, today, today);
  const list = todayTasks(tasks, me.id, today);
  const open = list.filter((t) => t.status === "open");
  const allDone = list.length > 0 && open.length === 0;
  const free = Math.max(0, cap - load.planned - load.done);
  const pool = fitsInDay(tasks, cap > 0 ? free : Number.POSITIVE_INFINITY).slice(0, 5);
  const days = week.map((d) => {
    const l = dayLoad(tasks, me.id, d, today);
    return { day: d, planned: l.planned + l.done, cap: user ? capacity(user, d, daysOff) : 0 };
  });
  const advice = weekAdvice(days, today);
  const later = tasks
    .filter((t) => t.assignee_id === me.id && t.status === "open" && !list.includes(t))
    .sort((a, b) => (a.planned_on ?? a.deadline ?? "9").localeCompare(b.planned_on ?? b.deadline ?? "9"))
    .slice(0, 8);
  const hard = (data?.hardDeadlines ?? []).filter((h) => h.owner_id === me.id || h.owner_id == null).slice(0, 5);
  const hasRoster = (user?.hours ?? []).some((h) => h > 0);

  return (
    <Page className="max-w-[1200px]">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            {parseDay(today).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })} · week{" "}
            {weekNumber(today)}
          </p>
          <h1 className="mt-1 font-display text-[32px] leading-tight">
            {greeting(new Date().getHours())} {me.name}
          </h1>
          <p className="mt-1.5 text-[15.5px] text-muted">
            {data ? statusSentence(open.length, open.reduce((s, t) => s + (t.estimate_minutes ?? 0), 0), cap, allDone, parseDay(today).getDay() === 5) : " "}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setImporting(true)}>
            <Sparkles /> Lijst omzetten
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus /> Nieuwe taak
          </Button>
        </div>
      </header>

      {q.isPending ? (
        <Loading />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="vandaag" className="rounded-[16px] border border-line bg-surface px-5 pb-2 pt-5">
              <h2 id="vandaag" className="font-heading text-[18px]">
                Vandaag
              </h2>
              {hasRoster ? (
                <DayBudget done={load.done} planned={load.planned} cap={cap} />
              ) : (
                <p className="mt-1 text-[13.5px] text-muted">
                  Geen rooster ingesteld. <Link to="/instellingen" className="text-primary underline">Stel je uren in</Link> om te zien of het past.
                </p>
              )}
              <div className="mt-2">
                <TaskList
                  tasks={list}
                  onOpen={setEditing}
                  empty={<p className="py-6 text-[14.5px] text-muted">Niets voor vandaag.</p>}
                />
              </div>
            </section>

            {later.length ? (
              <section aria-labelledby="straks" className="rounded-[16px] border border-line bg-surface px-5 pb-2 pt-5">
                <h2 id="straks" className="font-heading text-[18px]">
                  Hierna
                </h2>
                <TaskList tasks={later} onOpen={setEditing} />
              </section>
            ) : null}
          </div>

          <aside className="flex min-w-0 flex-col gap-6">
            <WeekBars days={days} today={today} advice={hasRoster ? advice : null} />
            <PoolFit tasks={pool} free={cap > 0 ? free : null} onOpen={setEditing} />
            {hard.length ? (
              <section className="rounded-[16px] bg-primary px-5 py-5 text-on-accent">
                <h2 className="font-heading text-[16px]">Uiterste datums</h2>
                <ul className="mt-3 flex flex-col gap-2.5 text-[14px]">
                  {hard.map((h) => {
                    const near = daysBetween(today, h.hard_deadline) <= 14;
                    return (
                      <li key={h.id} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">
                          {h.company_name} · {h.name}
                        </span>
                        <span className={cn("num shrink-0 font-semibold", near && "text-accent")}>{shortDate(h.hard_deadline)}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
          </aside>
        </div>
      )}

      <TaskSheet open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} task={editing} />
      <TaskSheet open={creating} onOpenChange={setCreating} />
      <ImportSheet open={importing} onOpenChange={setImporting} />
    </Page>
  );
}

function DayBudget({ done, planned, cap }: { done: number; planned: number; cap: number }) {
  const total = Math.max(cap, done + planned, 1);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="mt-3">
      <div
        className="flex h-3.5 overflow-hidden rounded-full bg-background"
        role="img"
        aria-label={`${formatMinutes(done)} af, ${formatMinutes(planned)} gepland, ${formatMinutes(cap)} beschikbaar`}
      >
        <div className="bg-good" style={{ width: pct(done) }} />
        <div className={cn(done + planned > cap ? "bg-warn" : "bg-primary/40")} style={{ width: pct(planned) }} />
      </div>
      <p className="num mt-1.5 text-[13px] text-muted">
        {formatMinutes(done)} af van {formatMinutes(done + planned)} gepland · {cap ? `${formatMinutes(cap)} beschikbaar` : "vandaag geen uren"}
      </p>
    </div>
  );
}

function WeekBars({ days, today, advice }: { days: { day: string; planned: number; cap: number }[]; today: string; advice: string | null }) {
  const max = Math.max(60, ...days.map((d) => Math.max(d.planned, d.cap)));
  return (
    <section className="rounded-[16px] border border-line bg-surface px-5 py-5">
      <h2 className="font-heading text-[16px]">Deze week</h2>
      <div className="mt-4 flex h-28 items-end gap-2" role="list">
        {days.map((d) => {
          const over = d.planned > d.cap;
          const isToday = d.day === today;
          return (
            <div key={d.day} role="listitem" className="flex flex-1 flex-col items-center gap-1">
              <span className="num text-[11.5px] text-muted">{d.planned ? (d.planned / 60).toFixed(1).replace(".0", "").replace(".", ",") : ""}</span>
              <div className="relative flex h-20 w-full items-end rounded-[6px] bg-background">
                {d.cap ? (
                  <div className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ bottom: `${(d.cap / max) * 100}%` }} />
                ) : null}
                <div
                  className={cn(
                    "w-full rounded-[6px]",
                    over ? "bg-warn" : isToday ? "bg-primary" : "bg-primary/35",
                    isToday && "ring-2 ring-accent",
                  )}
                  style={{ height: `${(d.planned / max) * 100}%` }}
                  aria-label={`${parseDay(d.day).toLocaleDateString("nl-NL", { weekday: "long" })}: ${formatMinutes(d.planned)} gepland, ${formatMinutes(d.cap)} beschikbaar`}
                />
              </div>
              <span className={cn("text-[12px]", isToday ? "font-bold" : "text-muted")}>
                {parseDay(d.day).toLocaleDateString("nl-NL", { weekday: "short" }).slice(0, 2)}
              </span>
            </div>
          );
        })}
      </div>
      {advice ? <p className="mt-3 text-[13.5px] text-warn">{advice}</p> : null}
    </section>
  );
}

function PoolFit({ tasks, free, onOpen }: { tasks: Task[]; free: number | null; onOpen: (t: Task) => void }) {
  const me = useMe().data?.user;
  const today = useToday();
  const pick = useAction((id: string) => assignTask({ data: { id, assignee_id: me!.id, planned_on: today } }), "Opgepakt");
  return (
    <section className="rounded-[16px] border border-line bg-surface px-5 py-5">
      <h2 className="font-heading text-[16px]">{free == null ? "In de pool" : "Past nog in je dag"}</h2>
      {free != null ? <p className="num mt-0.5 text-[13px] text-muted">{formatMinutes(free)} vrij</p> : null}
      {tasks.length === 0 ? (
        <p className="mt-3 text-[14px] text-muted">Niets in de pool dat nu past.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
              <button type="button" onClick={() => onOpen(t)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[14.5px] font-semibold">{t.title}</span>
                <span className="num block truncate text-[12.5px] text-muted">
                  {[t.company_name, t.estimate_minutes ? formatMinutes(t.estimate_minutes) : null, t.deadline ? shortDate(t.deadline) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
              <Button size="sm" variant="secondary" disabled={pick.isPending} onClick={() => pick.mutate(t.id)}>
                Pak op
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
