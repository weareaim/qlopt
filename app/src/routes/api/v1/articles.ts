// POST /api/v1/articles: suppliers, articles and product group links from the ERP.
//   Authorization: Bearer <API key from Settings, Connections>
//   { "articles": [ { leverancier_nummer, leverancier_naam, artikelnummer, artikelomschrijving,
//                     productgroep_code, type: "PL"|"HANDEL"|"BEWERKING", tht_dagen?, ph?, aw?, ean? } ] }
// English keys (supplier_ref, supplier_name, article_number, ...) work too. With an error in any row nothing
// is written and the answer lists the errors (422).
import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/v1/articles")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { apiCaller, importArticles } = await import("@/server/supplier-api");
        const caller = await apiCaller(request);
        if (!caller) return json({ error: "No access. Send a valid API key as Bearer token." }, 401);
        if (Number(request.headers.get("content-length") ?? 0) > 10 * 1024 * 1024)
          return json({ error: "At most 10 MB per call." }, 413);
        const body = (await request.json().catch(() => null)) as {
          articles?: unknown;
          artikelen?: unknown;
        } | null;
        const items = body?.articles ?? body?.artikelen;
        if (!Array.isArray(items) || items.some((x) => !x || typeof x !== "object"))
          return json({ error: 'Expected { "articles": [ { ... } ] }' }, 400);
        if (items.length > 5000) return json({ error: "At most 5000 rows per call." }, 413);
        try {
          const r = await importArticles(caller.organizationId, items as Record<string, unknown>[]);
          return json(r, r.errors.length ? 422 : 200);
        } catch (e) {
          console.error("[api/v1/articles]", e instanceof Error ? e.message : String(e));
          return json({ error: "The rows could not be saved." }, 500);
        }
      },
    },
  },
});
