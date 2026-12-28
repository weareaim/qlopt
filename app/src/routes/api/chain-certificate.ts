// Reads the certificate of a chain assurance system (Riskplaza or another) uploaded in the supplier specification.
//   POST /api/chain-certificate  { contact, path } -> { read: { matches, reason, system, holder, scope, valid_until } }
// The file must be in the supplier's own folder (checked by the portal policies). Nothing is saved in the form
// here: the supplier sees and checks what was read. What was read is kept in ai_extractions.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/chain-certificate")({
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
          .object({ contact: z.string().uuid(), path: z.string().min(1).max(600) })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid file." }, 400);
        const { contact, path } = parsed.data;
        const { asPortal, asSystem } = await import("@/server/db");
        const { contactOf } = await import("@/server/portal");
        const { readChainCertificate, ExtractError, AI_MODEL } = await import("@/server/extract");
        try {
          const c = await contactOf(user.id, contact);
          if (!c) return json({ error: "No access" }, 403);
          if (!path.startsWith(`${c.organization_id}/supplier-documents/${c.supplier_id}/`))
            return json({ error: "This file belongs to another folder." }, 403);
          const [file] = await asPortal(
            user.id,
            c.id,
            (tx) => tx`select name, mime_type, data from public.files where path = ${path}`,
          );
          if (!file) return json({ error: "File not found." }, 404);
          const read = await readChainCertificate({
            name: String(file.name),
            mime: (file.mime_type as string | null) ?? null,
            data: file.data as Buffer,
          });
          await asSystem(
            (tx) => tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${c.organization_id}, ${path}, ${"portal.chain_certificate"}, ${read.system ?? ""}, ${read.matches},
                      ${read.reason}, ${tx.json(read as never)}, ${AI_MODEL}, ${user.id}, ${`${c.full_name} (supplier)`})`,
          );
          return json({ read });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          console.error("[api/chain-certificate]", e instanceof Error ? e.message : String(e));
          return json({ error: "The document could not be read. Try again." }, 500);
        }
      },
    },
  },
});
