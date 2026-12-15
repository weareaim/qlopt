import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Page, PageHeader, Loading } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { assignTask } from "@/data/planning-api";
import {
  addDays,
  capacity,
  formatMinutes,
  parseDay,
  shortDate,
  taskDay,
  weekNumber,
  weekStart,
  workWeek,
  type PlanUser,
  type Task,
} from "@/domain/planning";
import { errorMessage, useRefresh } from "@/modules/crm/hooks";
import { usePlanning, useToday } from "@/modules/planning/hooks";
import { TaskSheet } from "@/modules/planning/task-sheet";

export const Route = createFileRoute("/team")({ component: TeamWeek });

const POOL = "pool";

function TeamWeek() {
  const today = useToday();
  const [monday, setMonday] = React.useState(() => weekStart(today));
  const week = workWeek(monday);
  const q = usePlanning(monday, week[4]);
  const refresh = useRefresh();
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [over, setOver] = React.useState<string | null>(null);
  const [moving, setMoving] = React.useState<Task | null>(null);
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [creating, setCreating] = React.useState(false);

  const users = q.data?.users ?? [];
  const daysOff = q.data?.daysOff ?? [];
  const tasks = q.data?.tasks ?? [];

  /** Op welke dag van deze week een kaart staat; null = valt buiten de week. */
  function column(t: Task): string | null {
    const d = t.status === "klaar" ? t.done_on : taskDay(t);
    if (d == null) return null;
    if (t.status === "open" && d < monday) return today >= monday && today <= week[4] ? today : monday; // te laat
    return week.includes(d) ? d : null;
  }
  const cell = (row: string, day: string) =>
    tasks.filter((t) => (row === POOL ? !t.assignee_id && t.status === "open" : t.assignee_id === row) && column(t) === day);
  const poolUndated = tasks.filter((t) => !t.assignee_id && t.status === "open" && taskDay(t) == null);
  const load = (u: PlanUser, day: string) => cell(u.id, day).reduce((s, t) => s + (t.estimate_minutes ?? 0), 0);

  const planned = users.reduce((s, u) => s + week.reduce((a, d) => a + load(u, d), 0), 0);
  const available = users.reduce((s, u) => s + week.reduce((a, d) => a + capacity(u, d, daysOff), 0), 0);
  const poolTasks = tasks.filter((t) => !t.assignee_id && t.status === "open");
  const poolMinutes = poolTasks.reduce((s, t) => s + (t.estimate_minutes ?? 0), 0);
  const tooFull = users.filter((u) => week.reduce((a, d) => a + load(u, d), 0) > week.reduce((a, d) => a + capacity(u, d, daysOff), 0));

  async function move(task: Task, assignee: string | null, day: string | null) {
    try {
      await assignTask({ data: { id: task.id, assignee_id: assignee, planned_on: day } });
      const who = assignee ? users.find((u) => u.id === assignee)?.initials : "de pool";
      toast.success(`${task.title}: ${who}${day ? `, ${shortDate(day)}` : ""}`, {
        action: {
          label: "Ongedaan maken",
          onClick: async () => {
            await assignTask({ data: { id: task.id, assignee_id: task.assignee_id, planned_on: task.planned_on } });
            await refresh();
          },
        },
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      await refresh();
    }
  }

  function dropProps(row: string, day: string) {
    const key = `${row}|${day}`;
    return {
      onDragOver: (e: React.DragEvent) => {
        if (!dragId) return;
        e.preventDefault();
        if (over !== key) setOver(key);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        const t = tasks.find((x) => x.id === dragId);
        setDragId(null);
        setOver(null);
        if (t) void move(t, row === POOL ? null : row, day);
      },
      "data-over": over === key || undefined,
    };
  }

  const card = (t: Task) => (
    <TaskCard
      key={t.id}
      task={t}
      pool={!t.assignee_id}
      dragging={dragId === t.id}
      onDragStart={() => setDragId(t.id)}
      onDragEnd={() => {
        setDragId(null);
        setOver(null);
      }}
      onTap={() => setMoving(t)}
    />
  );

  return (
    <Page className="max-w-[1400px]">
      <PageHeader
        title={`Week ${weekNumber(monday)}`}
        description={`${shortDate(monday)} tot en met ${shortDate(week[4])}. Sleep een kaart naar iemand, of tik erop.`}
        actions={
          <>
            <div className="flex">
              <Button variant="secondary" aria-label="Vorige week" onClick={() => setMonday(addDays(monday, -7))}>
                <ChevronLeft />
              </Button>
              <Button variant="quiet" onClick={() => setMonday(weekStart(today))} disabled={monday === weekStart(today)}>
                Deze week
              </Button>
              <Button variant="secondary" aria-label="Volgende week" onClick={() => setMonday(addDays(monday, 7))}>
                <ChevronRight />
              </Button>
            </div>
            <Button onClick={() => setCreating(true)}>
              <Plus /> Nieuwe taak
            </Button>
          </>
        }
      />

      {q.isPending ? (
        <Loading />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Gepland" value={formatMinutes(planned)} />
            <Stat label="Beschikbaar" value={formatMinutes(available)} />
            <Stat label="In de pool" value={`${poolTasks.length} · ${formatMinutes(poolMinutes)}`} />
            <Stat
              label="Te vol"
              value={tooFull.length ? tooFull.map((u) => u.initials).join(", ") : "Niemand"}
              warn={tooFull.length > 0}
            />
          </div>

          {poolUndated.length ? (
            <div className="mb-3 rounded-[12px] border border-dashed border-line-strong bg-surface/60 p-3">
              <p className="mb-2 text-[13px] font-semibold text-muted">Pool zonder datum</p>
              <div className="flex flex-wrap gap-2">{poolUndated.map(card)}</div>
            </div>
          ) : null}

          <div className="scroll-fade-x -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <div className="grid min-w-[920px] grid-cols-[200px_repeat(5,minmax(0,1fr))] overflow-hidden rounded-[16px] border border-line bg-surface">
              <div className="border-b border-line" />
              {week.map((d) => {
                const off = users.filter((u) => daysOff.some((o) => o.user_id === u.id && o.date === d));
                return (
                  <div key={d} className={cn("border-b border-l border-line px-3 py-2.5", d === today && "bg-accent/15")}>
                    <div className="text-[13.5px] font-semibold capitalize">
                      {parseDay(d).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}
                    </div>
                    {off.length ? <div className="text-[12px] text-muted">Vrij: {off.map((u) => u.initials).join(", ")}</div> : null}
                  </div>
                );
              })}

              <div className="border-b border-line bg-background/60 px-4 py-3">
                <div className="font-semibold">Pool</div>
                <div className="text-[12.5px] text-muted">Pak op of sleep naar iemand</div>
              </div>
              {week.map((d) => (
                <div
                  key={d}
                  {...dropProps(POOL, d)}
                  className="min-h-20 border-b border-l border-line bg-background/60 p-2 data-[over]:bg-primary-tint/60"
                >
                  <div className="flex flex-col gap-1.5">{cell(POOL, d).map(card)}</div>
                </div>
              ))}

              {users.map((u) => {
                const total = week.reduce((a, d) => a + load(u, d), 0);
                const cap = week.reduce((a, d) => a + capacity(u, d, daysOff), 0);
                return (
                  <React.Fragment key={u.id}>
                    <div className="border-b border-line px-4 py-3 last:border-0">
                      <div className="font-semibold">{u.name}</div>
                      <div className={cn("num text-[12.5px]", total > cap ? "font-semibold text-warn" : "text-good")}>
                        {formatMinutes(total)} van {formatMinutes(cap)}
                      </div>
                    </div>
                    {week.map((d) => {
                      const l = load(u, d);
                      const c = capacity(u, d, daysOff);
                      const overCap = l > c;
                      return (
                        <div
                          key={d}
                          {...dropProps(u.id, d)}
                          className={cn(
                            "min-h-24 border-b border-l border-line p-2 data-[over]:bg-primary-tint/60",
                            overCap && "bg-warn-tint/60",
                            d === today && !overCap && "bg-accent/5",
                          )}
                        >
                          <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-background" title={`${formatMinutes(l)} van ${formatMinutes(c)}`}>
                            <div className={cn("h-full", overCap ? "bg-warn" : "bg-primary/50")} style={{ width: `${Math.min(100, c ? (l / c) * 100 : l ? 100 : 0)}%` }} />
                          </div>
                          <div className="flex flex-col gap-1.5">{cell(u.id, d).map(card)}</div>
                        </div>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </>
      )}

      <MoveSheet
        task={moving}
        users={users}
        week={week}
        onClose={() => setMoving(null)}
        onMove={(assignee, day) => {
          const t = moving!;
          setMoving(null);
          void move(t, assignee, day);
        }}
        onOpen={() => {
          setEditing(moving);
          setMoving(null);
        }}
      />
      <TaskSheet open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} task={editing} />
      <TaskSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn("rounded-[14px] border px-4 py-3", warn ? "border-warn/40 bg-warn-tint" : "border-line bg-surface")}>
      <div className="text-[12.5px] font-semibold text-muted">{label}</div>
      <div className={cn("num mt-0.5 text-[18px] font-semibold", warn && "text-warn")}>{value}</div>
    </div>
  );
}

function TaskCard({
  task: t,
  pool,
  dragging,
  onDragStart,
  onDragEnd,
  onTap,
}: {
  task: Task;
  pool: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onTap: () => void;
}) {
  const done = t.status === "klaar";
  const waiting = t.run_status === "wacht_op_klant";
  return (
    <button
      type="button"
      draggable={!done}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", t.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onTap}
      className={cn(
        "w-full rounded-[8px] border px-2 py-1.5 text-left text-[12.5px] leading-snug",
        pool ? "border-dashed border-line-strong bg-surface" : t.run_id ? "border-transparent bg-primary-tint" : "border-line bg-surface",
        waiting && "border-transparent bg-warn-tint",
        done && "opacity-50 line-through",
        dragging && "opacity-40",
        !done && "cursor-grab active:cursor-grabbing",
      )}
    >
      <span className="block truncate font-semibold">
        {t.priority === "hoog" && !done ? <span className="text-bad">! </span> : null}
        {t.title}
      </span>
      <span className="num block truncate text-muted">
        {[t.company_name ?? "Intern", t.estimate_minutes ? formatMinutes(t.estimate_minutes) : null].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

/** Tikken in plaats van slepen: persoon en dag kiezen (werkt ook op de telefoon). */
function MoveSheet({
  task,
  users,
  week,
  onClose,
  onMove,
  onOpen,
}: {
  task: Task | null;
  users: PlanUser[];
  week: string[];
  onClose: () => void;
  onMove: (assignee: string | null, day: string | null) => void;
  onOpen: () => void;
}) {
  const [who, setWho] = React.useState("");
  const [day, setDay] = React.useState("");
  React.useEffect(() => {
    if (!task) return;
    setWho(task.assignee_id ?? POOL);
    setDay(task.planned_on ?? "");
  }, [task]);
  if (!task) return null;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={task.title}
      description={[task.company_name, task.run_name].filter(Boolean).join(" · ") || undefined}
      footer={
        <>
          <Button variant="secondary" className="md:mr-auto" onClick={onOpen}>
            Taak openen
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button disabled={task.status === "klaar"} onClick={() => onMove(who === POOL ? null : who, day || null)}>
            Verplaatsen
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Naar wie" className="grid grid-cols-2 gap-2">
          {[{ id: POOL, name: "Pool" }, ...users].map((u) => (
            <button
              key={u.id}
              type="button"
              role="radio"
              aria-checked={who === u.id}
              onClick={() => setWho(u.id)}
              className={cn(
                "h-12 rounded-[10px] border text-[15px] font-semibold",
                who === u.id ? "border-primary bg-primary text-on-accent" : "border-line-strong bg-surface",
              )}
            >
              {u.name}
            </button>
          ))}
        </div>
        <Field label="Dag" htmlFor="m-day">
          <NativeSelect id="m-day" value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">Geen vaste dag (telt op de deadline)</option>
            {week.map((d) => (
              <option key={d} value={d}>
                {parseDay(d).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })}
              </option>
            ))}
            {day && !week.includes(day) ? <option value={day}>{shortDate(day)}</option> : null}
          </NativeSelect>
        </Field>
        {task.deadline ? <p className="text-[13.5px] text-muted">Deadline {shortDate(task.deadline)}</p> : null}
      </div>
    </Sheet>
  );
}
