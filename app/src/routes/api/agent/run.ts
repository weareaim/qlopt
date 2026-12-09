// Run of the quality agent for every organisation, on demand from outside.
// The app server already runs it every hour by itself (src/server/scheduler.ts); this route is for
// an extra run from another scheduler:
//   POST /api/agent/run   header: x-cron-secret: <AGENT_CRON_SECRET>
// The secret lives in the environment (Cubli variables), never in code. Without it the route is closed.
import { createFileRoute } from "@tanstack/react-router";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const Route = createFileRoute("/api/agent/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.AGENT_CRON_SECRET ?? "";
        const given = request.headers.get("x-cron-secret") ?? "";
        if (secret.length < 32 || !safeEqual(given, secret)) {
          return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        }
        const { runAgentForAll } = await import("@/server/scheduler");
        return Response.json({ ok: true, results: await runAgentForAll() });
      },
    },
  },
});
