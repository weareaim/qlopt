// The hourly quality agent, run inside the app server (no pg_cron or outside scheduler needed).
// Each database call of the agent is its own transaction as the service role: the workflow
// triggers let it prepare and signal, never decide.
import { asService } from "./db";
import { SqlRepo } from "./sql-repo";

let running = false;

export async function runAgentForAll(): Promise<Record<string, unknown>> {
  const { runAgent, AGENT_ACTOR } = await import("@/agent/run");
  const orgs = await asService(AGENT_ACTOR.name, (tx) => tx`select id, modules from public.organizations`);
  const results: Record<string, unknown> = {};
  for (const org of orgs) {
    if ((org.modules as Record<string, boolean> | null)?.agent === false) continue;
    const repo = new SqlRepo(org.id as string, (fn) => asService(AGENT_ACTOR.name, fn));
    try {
      results[org.id as string] = await runAgent(repo, "schedule");
    } catch (e) {
      results[org.id as string] = { error: e instanceof Error ? e.message : String(e) };
    }
  }
  return results;
}

/** Every hour at minute 7 (as before with pg_cron). One run at a time per server. */
export function startScheduler(): void {
  if (process.env.AGENT_SCHEDULE === "off") return;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const results = await runAgentForAll();
      console.log("[agent] hourly run", JSON.stringify(results).slice(0, 500));
      // Once a day, in the morning (Dutch time): reminders to suppliers that turned them on.
      if (new Date().getUTCHours() === 7) {
        const { sendSupplierReminders } = await import("./portal");
        const sent = await sendSupplierReminders(new Date().toISOString().slice(0, 10));
        if (sent) console.log("[portal] supplier reminders sent:", sent);
      }
    } catch (e) {
      console.error("[agent] hourly run failed", e instanceof Error ? e.message : String(e));
    } finally {
      running = false;
    }
  };
  const scheduleNext = () => {
    const now = new Date();
    const next = new Date(now);
    next.setUTCMinutes(7, 0, 0);
    if (next <= now) next.setUTCHours(next.getUTCHours() + 1);
    setTimeout(() => {
      void tick().finally(scheduleNext);
    }, next.getTime() - now.getTime()).unref?.();
  };
  scheduleNext();
}
