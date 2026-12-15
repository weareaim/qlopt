import * as React from "react";
import { Play, Plus, Sparkles } from "lucide-react";
import { Section, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import { setRunStatus } from "@/data/planning-api";
import { RUN_STATUS, shortDate, sortTasks, type Task } from "@/domain/planning";
import { useAction } from "@/modules/crm/hooks";
import { useCompanyWork } from "./hooks";
import { TaskList } from "./task-list";
import { TaskSheet } from "./task-sheet";
import { StartWorkflowSheet } from "./workflow-sheets";
import { ImportSheet } from "./import-sheet";

/** Taken en workflows op de klantpagina. */
export function CompanyWork({ companyId }: { companyId: string }) {
  const q = useCompanyWork(companyId);
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [showDone, setShowDone] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const status = useAction((v: { id: string; status: "open" | "wacht_op_klant" | "gestopt" }) => setRunStatus({ data: v }));

  const tasks = q.data?.tasks ?? [];
  const runs = (q.data?.runs ?? []).filter((r) => r.status !== "gestopt" || r.open_tasks > 0);
  const open = sortTasks(tasks.filter((t) => t.status === "open"));
  const done = tasks.filter((t) => t.status === "klaar").sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));

  return (
    <Section
      title="Taken"
      aside={
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setImporting(true)}>
            <Sparkles /> Lijst
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setStarting(true)}>
            <Play /> Workflow
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
            <Plus /> Taak
          </Button>
        </div>
      }
    >
      {runs.length ? (
        <ul className="mb-3 flex flex-col gap-2">
          {runs.map((r) => {
            const s = RUN_STATUS[r.status];
            const pct = r.total_tasks ? Math.round(((r.total_tasks - r.open_tasks) / r.total_tasks) * 100) : 0;
            return (
              <li key={r.id} className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">{r.name}</span>
                  <StatusPill tone={s.tone}>{s.label}</StatusPill>
                  <span className="num text-[13px] text-muted">
                    {r.total_tasks - r.open_tasks} van {r.total_tasks} · deadline {shortDate(r.deadline)}
                    {r.hard_deadline ? ` · uiterst ${shortDate(r.hard_deadline)}` : ""}
                  </span>
                  <span className="ml-auto flex gap-1">
                    {r.status === "open" ? (
                      <Button size="sm" variant="quiet" onClick={() => status.mutate({ id: r.id, status: "wacht_op_klant" })}>
                        Wacht op klant
                      </Button>
                    ) : null}
                    {r.status === "wacht_op_klant" || r.status === "gestopt" ? (
                      <Button size="sm" variant="quiet" onClick={() => status.mutate({ id: r.id, status: "open" })}>
                        Loopt weer
                      </Button>
                    ) : null}
                    {r.status === "open" || r.status === "wacht_op_klant" ? (
                      <Button size="sm" variant="quiet" onClick={() => status.mutate({ id: r.id, status: "gestopt" })}>
                        Stoppen
                      </Button>
                    ) : null}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.name} ${pct}% af`}>
                  <div className="h-full bg-good" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <Panel className="px-4">
        <TaskList
          tasks={open}
          onOpen={setEditing}
          showCompany={false}
          showAssignee
          empty={<p className="py-4 text-[14px] text-muted">Geen open taken.</p>}
        />
      </Panel>
      {done.length ? (
        <div className="mt-2">
          <Button size="sm" variant="quiet" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Verberg afgerond" : `Afgerond (${done.length})`}
          </Button>
          {showDone ? (
            <Panel className="mt-2 px-4">
              <TaskList tasks={done} onOpen={setEditing} showCompany={false} showAssignee />
            </Panel>
          ) : null}
        </div>
      ) : null}

      <TaskSheet open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} task={editing} />
      <TaskSheet open={creating} onOpenChange={setCreating} companyId={companyId} />
      <StartWorkflowSheet open={starting} onOpenChange={setStarting} companyId={companyId} />
      <ImportSheet open={importing} onOpenChange={setImporting} companyId={companyId} />
    </Section>
  );
}
