// GET /api/export/delivery-status: CSV of may-deliver per supplier and product group, for the signed-in member.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/export/delivery-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await import("@/server/auth");
        const user = await auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
        if (!user) return new Response("Sign in again.", { status: 401 });
        const { asUser } = await import("@/server/db");
        const { deliveryStatusFor } = await import("@/server/supplier-api");
        const { toCsv, GROUP_STATES } = await import("@/domain/supplier-assurance");
        const today = new Date().toISOString().slice(0, 10);
        const csv = await asUser(user.id, async (tx) => {
          const [me] =
            await tx`select organization_id from public.people where user_id = ${user.id} and active`;
          if (!me) return null;
          const rows = await deliveryStatusFor(tx, String(me.organization_id), today);
          return toCsv(
            [
              "supplier_ref",
              "supplier_name",
              "product_group",
              "product_group_name",
              "product_type",
              "status",
              "may_deliver",
              "approved_until",
              "open",
            ],
            rows.map((r) => [
              r.supplier_ref,
              r.supplier_name,
              r.product_group_code,
              r.product_group_name,
              r.product_type,
              r.status ? GROUP_STATES[r.status].label : null,
              r.may_deliver,
              r.approved_until,
              r.open.join(" | "),
            ]),
          );
        });
        if (csv === null) return new Response("No access.", { status: 403 });
        return new Response(csv, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="delivery-status-${today}.csv"`,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
