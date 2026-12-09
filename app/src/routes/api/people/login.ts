// Gives a person in the organisation a login, or sets a new password for an existing one.
// Only people with the "people.manage" permission may call this; accounts are never self-service.
//   POST /api/people/login   (session cookie)   { person_id, password }
import { createFileRoute } from "@tanstack/react-router";

type Code = "unauthorized" | "forbidden" | "invalid" | "not_found" | "inactive" | "email_taken" | "failed";
const fail = (code: Code, status: number) => Response.json({ ok: false, code }, { status });

export const Route = createFileRoute("/api/people/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          return await handle(request);
        } catch (e) {
          console.error("[api/people/login]", e instanceof Error ? e.message : String(e));
          return fail("failed", 500);
        }
      },
    },
  },
});

async function handle(request: Request): Promise<Response> {
  const auth = await import("@/server/auth");
  const { asUser, asSystem } = await import("@/server/db");
  const caller = await auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
  if (!caller) return fail("unauthorized", 401);

  const body = (await request.json().catch(() => null)) as { person_id?: unknown; password?: unknown } | null;
  const personId = typeof body?.person_id === "string" ? body.person_id : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[0-9a-f-]{36}$/i.test(personId) || password.length < 8 || password.length > 72)
    return fail("invalid", 400);

  // As the caller: must be allowed to manage people, and the person must be in the same organisation.
  const check = await asUser(caller.id, async (tx) => {
    const [me] = await tx`select organization_id from public.people where user_id = ${caller.id} and active`;
    if (!me) return { error: fail("forbidden", 403) };
    const [{ allowed }] =
      await tx`select public.has_permission(${me.organization_id}, 'people.manage') as allowed`;
    if (!allowed) return { error: fail("forbidden", 403) };
    const [person] =
      await tx`select id, organization_id, email, user_id, active from public.people where id = ${personId}`;
    if (!person || person.organization_id !== me.organization_id) return { error: fail("not_found", 404) };
    if (!person.active) return { error: fail("inactive", 400) };
    return { person };
  });
  if ("error" in check) return check.error!;
  const person = check.person;

  if (person.user_id) {
    await auth.setPassword(person.user_id as string, password);
    return Response.json({ ok: true, created: false });
  }

  // New login, linked to the person, as system: auth.users is not reachable for users, and the
  // browser may never set people.user_id itself.
  const email = auth.normalizeEmail(String(person.email));
  const hash = await auth.hashPassword(password);
  const created = await asSystem(async (tx) => {
    const [taken] = await tx`select 1 from auth.users where email = ${email}`;
    if (taken) return false;
    const [u] =
      await tx`insert into auth.users (email, password_hash) values (${email}, ${hash}) returning id`;
    const linked =
      await tx`update public.people set user_id = ${u.id} where id = ${person.id} and user_id is null`;
    if (linked.count !== 1) throw new Error("Person changed while creating the login");
    return true;
  });
  if (!created) return fail("email_taken", 409);
  return Response.json({ ok: true, created: true });
}
