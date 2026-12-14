// POST /api/keys { name } -> { id, key }: creates an API key for the signed-in member's organisation.
// The key is shown once; the database keeps its hash. RLS requires settings.manage.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/keys")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await import("@/server/auth");
        const user = await auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
        if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
        const parsed = z
          .object({ name: z.string().trim().min(1).max(80) })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Give the key a name." }, 400);
        const { asUser } = await import("@/server/db");
        const { createApiKey } = await import("@/server/supplier-api");
        const org = await asUser(user.id, async (tx) => {
          const [me] =
            await tx`select organization_id from public.people where user_id = ${user.id} and active`;
          if (!me) return null;
          const [{ allowed }] =
            await tx`select public.has_permission(${me.organization_id}, 'settings.manage') as allowed`;
          return allowed ? String(me.organization_id) : null;
        });
        if (!org) return json({ error: "You may not manage connections." }, 403);
        return json(await createApiKey(user.id, org, parsed.data.name));
      },
    },
  },
});
