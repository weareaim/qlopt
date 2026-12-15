// GET /api/v1/delivery-status[?supplier=100234,100235]: may a supplier deliver a product group.
//   Authorization: Bearer <API key from Settings, Connections>
// One row per supplier and linked product group; a supplier without groups gets one row on its own status.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/delivery-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { apiCaller, deliveryStatusFor } = await import("@/server/supplier-api");
        const { asSystem } = await import("@/server/db");
        const caller = await apiCaller(request);
        if (!caller)
          return Response.json(
            { error: "No access. Send a valid API key as Bearer token." },
            { status: 401 },
          );
        const url = new URL(request.url);
        const refs = (url.searchParams.get("supplier") ?? url.searchParams.get("leverancier"))
          ?.split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const today = new Date().toISOString().slice(0, 10);
        const rows = await asSystem((tx) => deliveryStatusFor(tx, caller.organizationId, today, refs));
        return Response.json({ date: today, delivery_status: rows });
      },
    },
  },
});
