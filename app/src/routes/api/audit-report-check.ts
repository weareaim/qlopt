// The first check by AI of a supplier's GFSI audit report, for the reviewer (src/server/audit-report.ts).
//   GET  /api/audit-report-check?document=<id> -> { running, check, checked_at }
//   POST /api/audit-report-check { document }  -> the same, after running the check (again)
// Reading follows RLS; running it takes the right to approve suppliers.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

async function handle(request: Request, document: unknown, run: boolean): Promise<Response> {
  const auth = await import("@/server/auth");
  const user = await auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
  if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
  const id = z.string().uuid().safeParse(document);
  if (!id.success) return json({ error: "Invalid request." }, 400);
  const { asUser } = await import("@/server/db");
  const { checkAuditReport, isRunning, latestCheck } = await import("@/server/audit-report");
  const { ExtractError } = await import("@/server/extract");
  try {
    const [doc] = await asUser(
      user.id,
      (tx) => tx`select public.is_member(d.organization_id) as member,
          public.has_permission(d.organization_id, 'suppliers.approve') as may_run,
          (select p.full_name from public.people p where p.user_id = ${user.id}
            and p.organization_id = d.organization_id and p.active limit 1) as name
        from public.supplier_documents d where d.id = ${id.data}`,
    );
    // A supplier contact can read its own documents, but not what the check says about them.
    if (!doc?.member) return json({ error: "No access" }, 403);
    if (run) {
      if (!doc.may_run) return json({ error: "No access" }, 403);
      const { braked, AI_PER_HOUR, HOUR } = await import("@/server/brake");
      if (braked("ai", user.id, AI_PER_HOUR, HOUR))
        return json({ error: "Too many documents read in the last hour. Try again later." }, 429);
      await checkAuditReport(id.data, { id: user.id, name: String(doc.name ?? "") });
    }
    return json({ running: isRunning(id.data), ...((await latestCheck(id.data)) ?? {}) });
  } catch (e) {
    if (e instanceof ExtractError) return json({ error: e.message }, e.status);
    console.error("[api/audit-report-check]", e instanceof Error ? e.message : String(e));
    return json({ error: "The document could not be read. Try again." }, 500);
  }
}

export const Route = createFileRoute("/api/audit-report-check")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request, new URL(request.url).searchParams.get("document"), false),
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ error: "No access" }, 403);
        const body = (await request.json().catch(() => null)) as { document?: unknown } | null;
        return handle(request, body?.document, true);
      },
    },
  },
});
