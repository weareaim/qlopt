// Quick start in the supplier portal (from Jan Posthumus' snel starten): the supplier hands in existing documents
// and its website; AI proposes answers for the company details and the supplier specification.
//   POST /api/portal-quickstart  { contact, paths: [...], website? }
//     -> { proposals: [{ form, key, value, quote, source }], specTypeKey, websitePages }
// Files must be in the supplier's own folder (checked by the portal policies). Nothing is filled in here: the
// supplier ticks what to take over. What was read is kept in ai_extractions.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/portal-quickstart")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return json({ error: "No access" }, 403);
        const auth = await import("@/server/auth");
        const user = await auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
        if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
        {
          const { braked, AI_PER_HOUR, HOUR } = await import("@/server/brake");
          if (braked("ai", user.id, AI_PER_HOUR, HOUR))
            return json({ error: "Too many documents read in the last hour. Try again later." }, 429);
        }
        const parsed = z
          .object({
            contact: z.string().uuid(),
            paths: z.array(z.string().min(1).max(600)).max(10),
            website: z.string().max(300).optional(),
          })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid request." }, 400);
        const { contact, paths, website } = parsed.data;
        if (!paths.length && !website?.trim()) return json({ error: "Add a document or the website." }, 400);
        const { asPortal, asSystem } = await import("@/server/db");
        const { contactOf } = await import("@/server/portal");
        const { readQuickStart, ExtractError, AI_MODEL, aiKey } = await import("@/server/extract");
        if (!aiKey()) return json({ error: "Reading documents with AI is not set up on this server." }, 503);
        const { textFromWebsite, normaliseSite } = await import("@/server/website");
        const { prefillTargets, fitProposal, withHidden } = await import("@/domain/forms/engine");
        const { COMPANY_FORM, STANDARD_FORMS } = await import("@/domain/forms/standard");
        try {
          const c = await contactOf(user.id, contact);
          if (!c) return json({ error: "No access" }, 403);
          const own = `${c.organization_id}/supplier-documents/${c.supplier_id}/`;
          if (paths.some((p) => !p.startsWith(own)))
            return json({ error: "This file belongs to another folder." }, 403);
          if (website?.trim() && !normaliseSite(website))
            return json({ error: "This is not a web address." }, 400);
          const { files, spec, hidden } = await asPortal(user.id, c.id, async (tx) => {
            const files = paths.length
              ? await tx`select path, name, mime_type, data from public.files where path in ${tx(paths)}`
              : [];
            // The specification, when this customer asks it of this supplier.
            const [spec] = await tx`select t.key from public.supplier_document_types t, public.suppliers s
              where s.id = ${c.supplier_id} and t.organization_id = ${c.organization_id} and t.active
                and t.form = 'supplier_specification' and t.scope = 'supplier' and s.supplier_type = any(t.supplier_types)
              order by t.sort limit 1`;
            const settings = await tx`select form_key, hidden from public.form_settings
              where organization_id = ${c.organization_id}`;
            return {
              files,
              spec: spec ? String(spec.key) : null,
              hidden: Object.fromEntries(settings.map((r) => [String(r.form_key), r.hidden as string[]])),
            };
          });
          if (files.length !== paths.length) return json({ error: "File not found." }, 404);
          const forms = [COMPANY_FORM, ...(spec ? [STANDARD_FORMS.supplier_specification] : [])]
            .filter(Boolean)
            .map((f) => withHidden(f, hidden[f.key]));
          const site = website?.trim() ? await textFromWebsite(website) : { text: "", pages: 0 };
          const targets = Object.fromEntries(forms.map((f) => [f.key, prefillTargets(f)]));
          const read = await readQuickStart({
            documents: files.map((f) => ({
              name: String(f.name),
              mime: (f.mime_type as string | null) ?? null,
              data: f.data as Buffer,
            })),
            websiteText: site.text,
            forms: forms.map((f) => ({ key: f.key, title: f.title, targets: targets[f.key] })),
          });
          const seen = new Set<string>();
          const proposals = read.flatMap((a) => {
            const target = targets[a.form]?.find((t) => t.key === a.key);
            const value = target ? fitProposal(target, a.value) : null;
            const id = `${a.form}|${a.key}`;
            if (!target || value === null || seen.has(id)) return [];
            seen.add(id);
            return [
              { form: a.form, key: target.key, label: target.label, value, quote: a.quote, source: a.source },
            ];
          });
          // ai_extractions needs a file; a website-only read is not kept.
          if (paths.length)
            await asSystem(
              (tx) => tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${c.organization_id}, ${paths[0]}, ${"portal.quickstart"}, ${"quick start"}, ${proposals.length > 0},
                      ${site.pages ? `website: ${site.pages} pages` : ""}, ${tx.json({ proposals, paths } as never)}, ${AI_MODEL},
                      ${user.id}, ${`${c.full_name} (supplier)`})`,
            );
          return json({ proposals, specTypeKey: spec, websitePages: site.pages });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          console.error("[api/portal-quickstart]", e instanceof Error ? e.message : String(e));
          return json({ error: "The documents could not be read. Try again." }, 500);
        }
      },
    },
  },
});
