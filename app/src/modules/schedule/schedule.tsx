import * as React from "react";
import { Bot, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type { Task } from "@/domain/types";
import { TASK_STATUS } from "@/domain/status";
import { useListOptions, usePeople, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading } from "@/components/app/page";
import { ListToolbar, useFilteredRows } from "@/components/app/records";
import { Facts } from "@/components/app/detail";
import { FormSheet, type FieldDef } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusDot, StatusPill, type Tone } from "@/components/ui/status";
import { dueLabel, formatDate, formatDateTime, formatShortDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dateLocale, tr, trn } from "@/lib/i18n";

const RECURRENCE_OPTIONS = [
  {
    value: "weekly",
    get label() {
      return tr("Every week");
    },
  },
  {
    value: "monthly",
    get label() {
      return tr("Every month");
    },
  },
  {
    value: "quarterly",
    get label() {
      return tr("Every quarter");
    },
  },
  {
    value: "yearly",
    get label() {
      return tr("Every year");
    },
  },
];
const recurrenceLabel = (r: string | null) => RECURRENCE_OPTIONS.find((o) => o.value === r)?.label ?? null;

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const weekOpts = { weekStartsOn: 1 as const };

/** Next due date for a recurring task, counted from the planned date so the rhythm does not drift. */
export function nextDueDate(due: string, recurrence: string | null): string | null {
  const d = parseISO(due);
  switch (recurrence) {
    case "weekly":
      return iso(addWeeks(d, 1));
    case "monthly":
      return iso(addMonths(d, 1));
    case "quarterly":
      return iso(addQuarters(d, 1));
    case "yearly":
      return iso(addYears(d, 1));
    default:
      return null;
  }
}

const isOverdue = (t: Task) => t.status === "planned" && t.due_date < today();
const toneOf = (t: Task): Tone =>
  t.status === "done" ? "good" : t.status === "skipped" ? "neutral" : isOverdue(t) ? "bad" : "primary";

type View = "agenda" | "month";

export function SchedulePage() {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const rows = useRows("tasks", { order: { column: "due_date" } });
  const [filter, setFilter] = React.useState("mine");
  const [view, setView] = React.useState<View>("agenda");
  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const all = rows.data ?? [];

  const groups: Record<string, (t: Task) => boolean> = {
    mine: (t) => t.status === "planned" && t.assignee_id === me.id,
    all: (t) => t.status === "planned",
    done: (t) => t.status !== "planned",
  };
  const filtered = useFilteredRows(
    all.filter(groups[filter]),
    query,
    React.useCallback((t: Task) => `${t.title} ${t.kind} ${nameOf(t.assignee_id)}`, [nameOf]),
  );
  const open = all.find((t) => t.id === openId) ?? null;

  return (
    <Page>
      <PageHeader
        title={tr("Schedule")}
        description={tr("Planned quality activities: inspections, audits, mock recalls and reviews.")}
        actions={
          <>
            <ViewToggle view={view} onView={setView} />
            {can("records.edit") ? (
              <Button onClick={() => setCreating(true)}>
                <Plus />
                {tr("Plan activity")}
              </Button>
            ) : null}
          </>
        }
      />
      <ListToolbar
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={setFilter}
        filters={[
          { value: "mine", label: tr("Mine"), count: all.filter(groups.mine).length },
          { value: "all", label: tr("All"), count: all.filter(groups.all).length },
          { value: "done", label: tr("Done") },
        ]}
        placeholder={tr("Search activities")}
      />

      {rows.isLoading ? (
        <Loading />
      ) : view === "month" ? (
        <MonthView tasks={filtered} onOpen={setOpenId} />
      ) : filter === "done" ? (
        filtered.length ? (
          <TaskList
            tasks={[...filtered].sort((a, b) =>
              (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at),
            )}
            onOpen={setOpenId}
          />
        ) : (
          <EmptyState
            title={tr("Nothing completed yet")}
            text={tr("Activities you mark as done or skip are kept here.")}
          />
        )
      ) : (
        <Agenda tasks={filtered} onOpen={setOpenId} />
      )}

      <TaskSheet task={open} onClose={() => setOpenId(null)} />
      <TaskFormSheet open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function ViewToggle({ view, onView }: { view: View; onView: (v: View) => void }) {
  return (
    <div
      className="inline-flex h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface p-1"
      role="tablist"
      aria-label={tr("View")}
    >
      {(
        [
          ["agenda", "Agenda"],
          ["month", "Month"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          onClick={() => onView(v)}
          className={cn(
            "rounded-[6px] px-3.5 text-[13.5px] transition-colors",
            view === v ? "bg-primary-tint font-medium text-primary" : "text-muted hover:text-foreground",
          )}
        >
          {tr(label)}
        </button>
      ))}
    </div>
  );
}

function Agenda({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const t0 = today();
  const endThisWeek = iso(endOfWeek(parseISO(t0), weekOpts));
  const endNextWeeks = iso(addWeeks(parseISO(endThisWeek), 4));
  const buckets: { title: string; items: Task[] }[] = [
    { title: tr("Overdue"), items: tasks.filter((t) => t.due_date < t0) },
    { title: tr("This week"), items: tasks.filter((t) => t.due_date >= t0 && t.due_date <= endThisWeek) },
    {
      title: tr("Next weeks"),
      items: tasks.filter((t) => t.due_date > endThisWeek && t.due_date <= endNextWeeks),
    },
    { title: tr("Later"), items: tasks.filter((t) => t.due_date > endNextWeeks) },
  ].filter((b) => b.items.length);

  if (!buckets.length)
    return (
      <EmptyState
        title={tr("Nothing planned")}
        text={tr("Plan inspections, audits and reviews here, or let the quality agent suggest them.")}
      />
    );
  return (
    <>
      {buckets.map((b) => (
        <Section key={b.title} title={b.title} aside={b.items.length}>
          <TaskList tasks={b.items} onOpen={onOpen} />
        </Section>
      ))}
    </>
  );
}

function TaskList({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {tasks.map((t) => (
        <TaskRow key={t.id} task={t} onOpen={onOpen} />
      ))}
    </ul>
  );
}

function TaskRow({ task: t, onOpen }: { task: Task; onOpen: (id: string) => void }) {
  const { nameOf } = usePeople();
  const overdue = isOverdue(t);
  const meta = [tr(t.kind), nameOf(t.assignee_id), recurrenceLabel(t.recurrence)].filter(Boolean).join(", ");
  const dateText =
    t.status === "planned"
      ? formatShortDate(t.due_date)
      : `${TASK_STATUS[t.status].label} ${formatShortDate((t.completed_at ?? t.updated_at).slice(0, 10))}`;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(t.id)}
        className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-background md:gap-4 md:px-5"
      >
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[15px] font-medium leading-snug sm:truncate">{t.title}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-muted">
            {t.created_by_agent ? (
              <span title={tr("Planned by the agent")} className="inline-flex shrink-0 text-primary">
                <Bot className="size-3.5" aria-hidden />
                <span className="sr-only">{tr("Planned by the agent,")} </span>
              </span>
            ) : null}
            <span className="truncate">{meta}</span>
          </div>
        </div>
        <div className={cn("num shrink-0 text-right text-[13.5px]", overdue ? "text-bad" : "text-muted")}>
          {dateText}
          {overdue ? <div className="text-[12.5px]">{dueLabel(t.due_date)}</div> : null}
        </div>
        <ChevronRight className="hidden size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 sm:block" />
      </button>
    </li>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function MonthView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const [selected, setSelected] = React.useState(today());
  const [month, setMonth] = React.useState(() => startOfMonth(parseISO(today())));
  const byDay = React.useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) m.set(t.due_date, [...(m.get(t.due_date) ?? []), t]);
    return m;
  }, [tasks]);

  const gridStart = startOfWeek(month, weekOpts);
  const gridEnd = endOfWeek(endOfMonth(month), weekOpts);
  const days: Date[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);

  const weekStart = startOfWeek(parseISO(selected), weekOpts);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const dayTasks = byDay.get(selected) ?? [];

  const select = (d: string) => {
    setSelected(d);
    setMonth(startOfMonth(parseISO(d)));
  };

  return (
    <>
      {/* Phones: compact week strip */}
      <div className="md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[14px] font-medium">
            {format(weekStart, "MMMM yyyy", { locale: dateLocale() })}
          </span>
          <div className="flex">
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("Previous week")}
              onClick={() => select(iso(addDays(parseISO(selected), -7)))}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("Next week")}
              onClick={() => select(iso(addDays(parseISO(selected), 7)))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 rounded-[var(--radius-panel)] border border-line bg-surface p-1.5">
          {week.map((d, i) => (
            <DayCell
              key={iso(d)}
              date={d}
              label={tr(WEEKDAYS[i])}
              tasks={byDay.get(iso(d)) ?? []}
              selected={iso(d) === selected}
              onSelect={select}
              compact
            />
          ))}
        </div>
      </div>

      {/* Desktop: month grid */}
      <div className="hidden md:block">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[16px] font-semibold tracking-tight">
            {format(month, "MMMM yyyy", { locale: dateLocale() })}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="quiet" size="sm" onClick={() => select(today())}>
              {tr("Today")}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("Previous month")}
              onClick={() => setMonth(addMonths(month, -1))}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("Next month")}
              onClick={() => setMonth(addMonths(month, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          <div className="grid grid-cols-7 border-b border-line">
            {WEEKDAYS.map((w) => tr(w)).map((w) => (
              <div key={w} className="px-3 py-2 text-[12.5px] text-muted">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d, i) => (
              <div
                key={iso(d)}
                className={cn("border-line", i % 7 !== 6 && "border-r", i < days.length - 7 && "border-b")}
              >
                <DayCell
                  date={d}
                  tasks={byDay.get(iso(d)) ?? []}
                  selected={iso(d) === selected}
                  muted={!isSameMonth(d, month)}
                  onSelect={setSelected}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <Section
        title={format(parseISO(selected), "EEEE d MMMM", { locale: dateLocale() })}
        aside={dayTasks.length || undefined}
        className="mt-6"
      >
        {dayTasks.length ? (
          <TaskList tasks={dayTasks} onOpen={onOpen} />
        ) : (
          <p className="text-[14px] text-muted">{tr("Nothing planned on this day.")}</p>
        )}
      </Section>
    </>
  );
}

function DayCell({
  date,
  label,
  tasks,
  selected,
  muted,
  compact,
  onSelect,
}: {
  date: Date;
  label?: string;
  tasks: Task[];
  selected: boolean;
  muted?: boolean;
  compact?: boolean;
  onSelect: (d: string) => void;
}) {
  const d = iso(date);
  const isToday = d === today();
  return (
    <button
      type="button"
      onClick={() => onSelect(d)}
      aria-pressed={selected}
      aria-label={`${format(date, "d MMMM", { locale: dateLocale() })}, ${trn(tasks.length, "{n} activity", "{n} activities")}`}
      className={cn(
        "flex w-full flex-col transition-colors",
        compact
          ? "min-h-16 items-center gap-1 rounded-[10px] py-2"
          : "h-20 items-start gap-2 p-2.5 hover:bg-background",
        selected && (compact ? "bg-primary-tint" : "bg-primary-tint hover:bg-primary-tint"),
      )}
    >
      {label ? <span className="text-[11.5px] text-muted">{label}</span> : null}
      <span
        className={cn(
          "num flex size-7 items-center justify-center rounded-full text-[13.5px]",
          muted && "text-faint",
          isToday && "bg-primary font-medium text-on-accent",
          selected && !isToday && "font-medium text-primary",
        )}
      >
        {format(date, "d")}
      </span>
      <span className="flex flex-wrap gap-1">
        {tasks.slice(0, 4).map((t) => (
          <StatusDot key={t.id} tone={toneOf(t)} className="size-1.5" />
        ))}
      </span>
    </button>
  );
}

function TaskSheet({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { me, can } = useReadySession();
  const { nameOf } = usePeople();
  const { insert, update } = useTable("tasks");
  const [skipping, setSkipping] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [busy, setBusy] = React.useState(false);
  const last = React.useRef<Task | null>(null);
  if (task) last.current = task;
  const t = task ?? last.current;

  React.useEffect(() => {
    setSkipping(false);
    setNote("");
  }, [task?.id]);

  const finish = async (status: "done" | "skipped") => {
    if (!t) return;
    setBusy(true);
    try {
      await update.mutateAsync({
        id: t.id,
        patch: {
          status,
          completed_at: new Date().toISOString(),
          ...(status === "skipped"
            ? {
                note: `${t.note ? t.note + "\n\n" : ""}${tr("Skipped by {name}", { name: me.full_name })}: ${note.trim()}`,
              }
            : {}),
        },
      });
      const next = nextDueDate(t.due_date, t.recurrence);
      if (next) {
        await insert.mutateAsync({
          title: t.title,
          kind: t.kind,
          assignee_id: t.assignee_id,
          recurrence: t.recurrence,
          created_by_agent: t.created_by_agent,
          due_date: next,
          status: "planned",
          completed_at: null,
          note: null,
        });
      }
      toast.success(
        `${status === "done" ? tr("Marked as done") : tr("Skipped")}${next ? tr(", next one planned for {date}", { date: formatDate(next) }) : ""}`,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const editable = !!t && t.status === "planned" && can("records.edit");

  return (
    <>
      <Sheet
        open={!!task}
        onOpenChange={(o) => !o && onClose()}
        title={t?.title ?? tr("Activity")}
        description={
          t
            ? `${tr(t.kind)}, ${t.status === "planned" ? dueLabel(t.due_date).toLowerCase() : TASK_STATUS[t.status].label.toLowerCase()}`
            : undefined
        }
        footer={
          editable ? (
            skipping ? (
              <>
                <Button variant="secondary" onClick={() => setSkipping(false)}>
                  {tr("Cancel")}
                </Button>
                <Button disabled={!note.trim() || busy} onClick={() => finish("skipped")}>
                  {tr("Skip activity")}
                </Button>
              </>
            ) : (
              <>
                <Button variant="quiet" onClick={() => setSkipping(true)}>
                  {tr("Skip")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (!t) return;
                    setEditing(t);
                    onClose();
                  }}
                >
                  {tr("Edit")}
                </Button>
                <Button disabled={busy} onClick={() => finish("done")}>
                  {tr("Mark as done")}
                </Button>
              </>
            )
          ) : undefined
        }
      >
        {t ? (
          <div className="flex flex-col gap-6">
            <div>
              <StatusPill tone={toneOf(t) === "bad" ? "bad" : TASK_STATUS[t.status].tone}>
                {isOverdue(t) ? tr("Overdue") : TASK_STATUS[t.status].label}
              </StatusPill>
            </div>
            <Facts
              items={[
                { label: tr("Due"), value: formatDate(t.due_date) },
                { label: tr("Assignee"), value: nameOf(t.assignee_id) },
                { label: tr("Kind"), value: tr(t.kind) },
                { label: tr("Repeats"), value: recurrenceLabel(t.recurrence) ?? tr("Does not repeat") },
                ...(t.completed_at
                  ? [
                      {
                        label: t.status === "skipped" ? tr("Skipped") : tr("Completed"),
                        value: formatDateTime(t.completed_at),
                      },
                    ]
                  : []),
                ...(t.note ? [{ label: tr("Note"), value: t.note, wide: true }] : []),
                ...(t.created_by_agent
                  ? [{ label: tr("Origin"), value: tr("Planned by the agent"), wide: true }]
                  : []),
              ]}
            />
            {skipping ? (
              <Field
                label={tr("Why is it skipped")}
                htmlFor="skip-note"
                required
                hint={t.recurrence ? tr("The next occurrence is still planned.") : undefined}
              >
                <Textarea id="skip-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            ) : null}
          </div>
        ) : null}
      </Sheet>
      <TaskFormSheet
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        task={editing ?? undefined}
      />
    </>
  );
}

function TaskFormSheet({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  task?: Task;
}) {
  const { me } = useReadySession();
  const { options } = usePeople();
  const kinds = useListOptions("activity_type");
  const { insert, update } = useTable("tasks");
  const kindOptions =
    task && !kinds.some((k) => k.value === task.kind)
      ? [...kinds, { value: task.kind, label: tr(task.kind) }]
      : kinds;
  const fields: FieldDef[] = [
    {
      name: "title",
      label: tr("Activity"),
      type: "text",
      required: true,
      wide: true,
      placeholder: tr("e.g. Hygiene inspection, packing area"),
    },
    { name: "kind", label: tr("Kind"), type: "select", options: kindOptions, required: true },
    { name: "due_date", label: tr("Date"), type: "date", required: true },
    { name: "assignee_id", label: tr("Assignee"), type: "select", options, required: true },
    {
      name: "recurrence",
      label: tr("Repeats"),
      type: "select",
      options: RECURRENCE_OPTIONS,
      hint: tr("Leave empty for a one-off."),
    },
  ];
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={task ? tr("Edit activity") : tr("Plan activity")}
      fields={fields}
      initial={task ? { ...task } : { assignee_id: me.id, due_date: today(), recurrence: null }}
      submitLabel={task ? tr("Save changes") : tr("Plan activity")}
      onSubmit={async (v) => {
        const patch: Partial<Task> = {
          title: String(v.title),
          kind: String(v.kind),
          due_date: String(v.due_date),
          assignee_id: (v.assignee_id as string) ?? null,
          recurrence: (v.recurrence as string) || null,
        };
        if (task) {
          await update.mutateAsync({ id: task.id, patch });
          toast.success(tr("Activity updated"));
        } else {
          await insert.mutateAsync({
            ...patch,
            status: "planned",
            completed_at: null,
            note: null,
            created_by_agent: false,
          });
          toast.success(tr("Planned for {date}", { date: formatDate(patch.due_date) }));
        }
      }}
    />
  );
}
