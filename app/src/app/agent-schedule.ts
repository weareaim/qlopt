import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useReadySession } from "./session";
import { runAgent } from "@/agent/run";

let checking = false;

const MIN_INTERVAL_MS = 60 * 60 * 1000;

/**
 * In demo mode the agent runs in the browser: on sign-in, and then hourly while the app is open.
 * Live, it runs on the server every hour (src/server/scheduler.ts), so nothing happens here.
 */
export function useScheduledAgent() {
  const { repo, demo, organization } = useReadySession();
  const qc = useQueryClient();

  React.useEffect(() => {
    if (!demo || organization.modules.agent === false) return;
    const tick = async () => {
      if (checking) return;
      checking = true;
      try {
        await maybeRun();
      } finally {
        checking = false;
      }
    };
    const maybeRun = async () => {
      const runs = await repo.list("agent_runs", { order: { column: "started_at", ascending: false } });
      const last = runs[0]?.started_at ? Date.parse(runs[0].started_at) : 0;
      if (Date.now() - last < MIN_INTERVAL_MS) return;
      await runAgent(repo, "schedule");
      await qc.invalidateQueries();
    };
    void tick();
    const t = window.setInterval(() => void tick(), 5 * 60 * 1000);
    return () => window.clearInterval(t);
  }, [repo, demo, organization, qc]);
}
