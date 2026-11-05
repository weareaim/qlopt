import * as React from "react";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useRows } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section, EmptyState, Loading } from "@/components/app/page";
import { ListToolbar, useFilteredRows } from "@/components/app/records";
import { Button } from "@/components/ui/button";
import { FindingList, sortFindings } from "./finding-item";
import { runAgent } from "@/agent/run";
import { AUTONOMY_LABELS, NEVER_AUTONOMOUS } from "@/agent/rules";
import type { Finding } from "@/domain/types";
import { ago } from "@/lib/format";

const AGENT = "Quality agent";

export function AgentPage() {
  const { repo, can } = useReadySession();
  const qc = useQueryClient();
  const findingsQ = useRows("findings", { order: { column: "created_at", ascending: false } });
  const runs = useRows("agent_runs", { order: { column: "started_at", ascending: false } }).data ?? [];
  const [filter, setFilter] = React.useState("open");
  const [query, setQuery] = React.useState("");
  const [running, setRunning] = React.useState(false);
  const all = findingsQ.data ?? [];

  const groups: Record<string, (f: Finding) => boolean> = {
    open: (f) => f.status === "open",
    agent: (f) => f.status === "resolved" && f.handled_by === AGENT,
    people: (f) =>
      (f.status === "accepted" || f.status === "resolved" || f.status === "dismissed") &&
      f.handled_by !== AGENT,
    all: () => true,
  };
  const filtered = useFilteredRows(
    sortFindings(all.filter(groups[filter])),
    query,
    React.useCallback((f: Finding) => `${f.title} ${f.detail} ${f.source_label}`, []),
  );
  const last = runs[0];

  const runNow = async () => {
    setRunning(true);
    try {
      const r = await runAgent(repo, "manual");
      await qc.invalidateQueries();
      toast.success(
        r.newFindings
          ? `${r.newFindings} new ${r.newFindings === 1 ? "finding" : "findings"}, ${r.actionsTaken} handled by the agent`
          : "Checked everything. Nothing new.",
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <Page>
      <PageHeader
        title="Quality agent"
        description={
          last
            ? `Checks every record against your HACCP plan, specifications and procedures. Last check ${ago(last.started_at)}, ${last.checked} rules.`
            : "Checks every record against your HACCP plan, specifications and procedures."
        }
        actions={
          can("records.edit") ? (
            <Button variant="secondary" onClick={runNow} disabled={running}>
              <RefreshCw className={running ? "animate-spin" : undefined} />
              {running ? "Checking…" : "Check now"}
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
          { value: "open", label: "Needs a person", count: all.filter(groups.open).length },
          { value: "agent", label: "Handled by the agent", count: all.filter(groups.agent).length },
          { value: "people", label: "Handled by people", count: all.filter(groups.people).length },
          { value: "all", label: "All" },
        ]}
        placeholder="Search findings"
      />

      {findingsQ.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <FindingList findings={filtered} />
      ) : (
        <EmptyState
          title={filter === "open" ? "Nothing needs a person right now" : "No findings in this view"}
          text="The agent checks again every hour, and whenever you choose Check now."
        />
      )}

      <Section title="How the agent works" className="mt-12">
        <div className="grid gap-8 md:grid-cols-2">
          <dl className="flex flex-col gap-4">
            {(Object.keys(AUTONOMY_LABELS) as (keyof typeof AUTONOMY_LABELS)[]).map((k) => (
              <div key={k}>
                <dt className="text-[14px] font-medium">{AUTONOMY_LABELS[k].name}</dt>
                <dd className="text-[14px] text-muted">{AUTONOMY_LABELS[k].text}</dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="text-[14px] font-medium">It never does this on its own</p>
            <ul className="mt-2 flex flex-col gap-1.5 text-[14px] text-muted">
              {NEVER_AUTONOMOUS.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            {can("agent.configure") ? (
              <Link
                to="/settings"
                search={{ tab: "agent" } as never}
                className="mt-4 inline-block text-[14px] text-primary hover:underline"
              >
                Choose what the agent may do
              </Link>
            ) : null}
          </div>
        </div>
      </Section>
    </Page>
  );
}
