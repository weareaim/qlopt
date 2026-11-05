// Gives a person in the organisation a login, or sets a new password for an existing one.
// Only people with the "people.manage" permission may call this; accounts are never self-service.
//   POST /api/people/login   Authorization: Bearer <access token>   { person_id, password }
import { createFileRoute } from "@tanstack/react-router";

type Code = "unauthorized" | "forbidden" | "invalid" | "not_found" | "inactive" | "email_taken" | "failed";

const fail = (code: Code, status: number, detail?: string) =>
  Response.json({ ok: false, code, detail }, { status });

export const Route = createFileRoute("/api/people/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          return await handle(request);
        } catch (e) {
          const detail = e instanceof Error ? e.message : String(e);
          console.error("[api/people/login]", detail);
          return fail("failed", 500, detail);
        }
      },
    },
  },
});

async function handle(request: Request): Promise<Response> {
  {
    {
      {
        const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
        if (!token) return fail("unauthorized", 401);
        const body = (await request.json().catch(() => null)) as {
          person_id?: unknown;
          password?: unknown;
        } | null;
        const personId = typeof body?.person_id === "string" ? body.person_id : "";
        const password = typeof body?.password === "string" ? body.password : "";
        if (!personId || password.length < 8 || password.length > 72) return fail("invalid", 400);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(token);
        if (authError || !auth.user) return fail("unauthorized", 401);

        // The caller must be an active member with permission to manage people.
        const { data: caller } = await supabaseAdmin
          .from("people")
          .select("organization_id, role_key, active")
          .eq("user_id", auth.user.id)
          .maybeSingle();
        if (!caller?.active) return fail("forbidden", 403);
        const { data: role } = await supabaseAdmin
          .from("roles")
          .select("permissions")
          .eq("organization_id", caller.organization_id)
          .eq("key", caller.role_key)
          .maybeSingle();
        if (!(role?.permissions as string[] | undefined)?.includes("people.manage"))
          return fail("forbidden", 403);

        // The person must belong to the same organisation.
        const { data: person } = await supabaseAdmin
          .from("people")
          .select("id, organization_id, email, full_name, user_id, active")
          .eq("id", personId)
          .maybeSingle();
        if (!person || person.organization_id !== caller.organization_id) return fail("not_found", 404);
        if (!person.active) return fail("inactive", 400);

        if (person.user_id) {
          const { error } = await supabaseAdmin.auth.admin.updateUserById(person.user_id, { password });
          if (error) return fail("failed", 500, error.message);
          return Response.json({ ok: true, created: false });
        }

        const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
          email: String(person.email).trim().toLowerCase(),
          password,
          email_confirm: true,
          user_metadata: { full_name: person.full_name },
        });
        if (error || !created.user) {
          const taken = /already|registered|exists/i.test(error?.message ?? "");
          return fail(taken ? "email_taken" : "failed", taken ? 409 : 500, error?.message);
        }
        const { error: linkError } = await supabaseAdmin
          .from("people")
          .update({ user_id: created.user.id })
          .eq("id", person.id)
          .is("user_id", null);
        if (linkError) {
          await supabaseAdmin.auth.admin.deleteUser(created.user.id);
          return fail("failed", 500, linkError.message);
        }
        return Response.json({ ok: true, created: true });
      }
    }
  }
}
