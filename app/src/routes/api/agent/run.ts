// Scheduled run of the quality agent for every organisation (Supabase mode).
// Call hourly from pg_cron or any scheduler:
//   POST /api/agent/run   header: x-cron-secret: <AGENT_CRON_SECRET>
// The secret lives in the environment (Lovable Cloud secrets) and in the Supabase vault for pg_cron,
// never in code or in the cron command itself.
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
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { SupabaseRepo } = await import("@/data/supabase-repo");
        const { runAgent } = await import("@/agent/run");
        const { data: orgs, error } = await supabaseAdmin.from("organizations").select("id, modules");
        if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

        const results: Record<string, unknown> = {};
        for (const org of orgs ?? []) {
          if ((org.modules as Record<string, boolean>)?.agent === false) continue;
          try {
            results[org.id] = await runAgent(new SupabaseRepo(org.id, supabaseAdmin), "schedule");
          } catch (e) {
            results[org.id] = { error: e instanceof Error ? e.message : String(e) };
          }
        }
        return Response.json({ ok: true, results });
      },
    },
  },
});
