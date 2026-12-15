import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { addTime, assignTask, completeTask } from "@/data/planning-api";
import { formatMinutes, parseMinutes, taskLabel, type Task } from "@/domain/planning";
import { useMe } from "@/app/session";
import { errorMessage, useAction, useRefresh } from "@/modules/crm/hooks";
import { useToday } from "./hooks";

/** Lijst van taken met afvinken, tijd bij afvinken en ongedaan maken. */
export function TaskList({
  tasks,
  onOpen,
  showCompany = true,
  showAssignee = false,
  empty,
}: {
  tasks: Task[];
  onOpen: (t: Task) => void;
  showCompany?: boolean;
  showAssignee?: boolean;
  empty?: React.ReactNode;
}) {
  // Taken die net zijn afgevinkt: daaronder de vraag hoe lang het duurde.
  const [askTime, setAskTime] = React.useState<Set<string>>(new Set());
  if (!tasks.length) return <>{empty ?? null}</>;
  return (
    <ul className="flex flex-col">
      {tasks.map((t) => (
        <li key={t.id} className="border-b border-line last:border-0">
          <TaskRow
            task={t}
            onOpen={() => onOpen(t)}
            showCompany={showCompany}
            showAssignee={showAssignee}
            onDone={() => setAskTime((s) => new Set(s).add(t.id))}
            onUndone={() =>
              setAskTime((s) => {
                const n = new Set(s);
                n.delete(t.id);
                return n;
              })
            }
          />
          {askTime.has(t.id) && t.status === "klaar" ? (
            <TimeStrip
              task={t}
              onClose={() =>
                setAskTime((s) => {
                  const n = new Set(s);
                  n.delete(t.id);
                  return n;
                })
              }
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function TaskRow({
  task: t,
  onOpen,
  showCompany,
  showAssignee,
  onDone,
  onUndone,
}: {
  task: Task;
  onOpen: () => void;
  showCompany: boolean;
  showAssignee: boolean;
  onDone: () => void;
  onUndone: () => void;
}) {
  const today = useToday();
  const me = useMe().data?.user;
  const refresh = useRefresh();
  const [busy, setBusy] = React.useState(false);
  const done = t.status === "klaar";
  const label = taskLabel(t, today);
  const pick = useAction(() => assignTask({ data: { id: t.id, assignee_id: me!.id, planned_on: today } }), "Opgepakt");

  async function toggle() {
    setBusy(true);
    try {
      await completeTask({ data: { id: t.id, done: !done } });
      if (!done) {
        onDone();
        toast.success(`Klaar: ${t.title}`, {
          action: {
            label: "Ongedaan maken",
            onClick: async () => {
              await completeTask({ data: { id: t.id, done: false } });
              onUndone();
              await refresh();
            },
          },
        });
      } else onUndone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  const sub = [showCompany ? t.company_name : null, t.run_name, showAssignee ? (t.assignee_initials ?? "Pool") : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={cn("flex items-center gap-3 py-3", done && "opacity-55")}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `${t.title} weer openzetten` : `${t.title} afvinken`}
        disabled={busy}
        onClick={toggle}
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          "before:block before:size-7 before:rounded-[8px] before:border-2 before:content-['']",
          done ? "before:border-good before:bg-good" : "before:border-line-strong hover:before:border-primary",
          "relative",
        )}
      >
        {done ? <Check className="absolute size-4 text-white" strokeWidth={3} /> : null}
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className={cn("block truncate text-[15px] font-semibold", done && "line-through")}>
          {t.priority === "hoog" && !done ? <span className="mr-1.5 text-bad">!</span> : null}
          {t.title}
        </span>
        {sub ? <span className="block truncate text-[13px] text-muted">{sub}</span> : null}
      </button>
      {!done && !t.assignee_id && me ? (
        <Button size="sm" variant="secondary" disabled={pick.isPending} onClick={() => pick.mutate(undefined)}>
          Pak op
        </Button>
      ) : null}
      <div className="flex shrink-0 flex-col items-end gap-1">
        <StatusPill tone={label.tone}>{label.text}</StatusPill>
        {t.estimate_minutes ? (
          <span className="num text-[12.5px] text-muted">{formatMinutes(done && t.minutes_spent ? t.minutes_spent : t.estimate_minutes)}</span>
        ) : null}
      </div>
    </div>
  );
}

/** "Hoe lang was je bezig?" direct onder een afgevinkte taak; voorgevuld met de inschatting. */
function TimeStrip({ task, onClose }: { task: Task; onClose: () => void }) {
  const [value, setValue] = React.useState(task.estimate_minutes ? String(task.estimate_minutes) : "");
  const minutes = parseMinutes(value);
  const save = useAction(() => addTime({ data: { task_id: task.id, company_id: task.company_id, minutes: minutes! } }));
  return (
    <form
      className="mb-3 flex flex-wrap items-center gap-2 rounded-[10px] bg-good-tint px-3 py-2 text-[14px]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (minutes && (await save.mutateAsync(undefined).catch(() => null))) {
          toast.success(`${formatMinutes(minutes)} geschreven`);
          onClose();
        }
      }}
    >
      <label htmlFor={`time-${task.id}`} className="font-semibold text-good">
        Hoe lang was je bezig?
      </label>
      <Input
        id={`time-${task.id}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-10 w-24"
        placeholder="min"
        autoFocus
      />
      <span className="text-muted">{minutes ? formatMinutes(minutes) : ""}</span>
      <Button type="submit" size="sm" disabled={!minutes || save.isPending}>
        Klopt
      </Button>
      <Button size="sm" variant="quiet" onClick={onClose}>
        Overslaan
      </Button>
    </form>
  );
}
