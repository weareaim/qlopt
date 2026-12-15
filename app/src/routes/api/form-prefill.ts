// Proposes answers for an online form from a document the supplier uploaded (supplier portal).
//   POST /api/form-prefill  { contact, path, type_key } -> { proposals: [{ key, label, value, quote }] }
// The file must be in the supplier's own folder (checked by the portal policies). Only plain fields and
// matrix cells are proposed (prefillTargets); declarations, signatures and files never. Nothing is saved
// in the form here: the supplier confirms each proposal. What was read is kept in ai_extractions.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/form-prefill")({
  server: {
    handlers: {
      POST: async ({ request }) => {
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
            path: z.string().min(1).max(600),
            type_key: z.string().min(1).max(100),
          })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid file." }, 400);
        const { contact, path, type_key } = parsed.data;
        const { asPortal, asSystem } = await import("@/server/db");
        const { contactOf } = await import("@/server/portal");
        const { readFormAnswers, ExtractError, AI_MODEL } = await import("@/server/extract");
        const { prefillTargets, fitProposal, withHidden } = await import("@/domain/forms/engine");
        const { STANDARD_FORMS } = await import("@/domain/forms/standard");
        try {
          const c = await contactOf(user.id, contact);
          if (!c) return json({ error: "No access" }, 403);
          if (!path.startsWith(`${c.organization_id}/supplier-documents/${c.supplier_id}/`))
            return json({ error: "This file belongs to another folder." }, 403);
          const [file, type, setting] = await asPortal(user.id, c.id, async (tx) => [
            (await tx`select name, mime_type, data from public.files where path = ${path}`)[0],
            (
              await tx`select form from public.supplier_document_types
              where organization_id = ${c.organization_id} and key = ${type_key}`
            )[0],
            (
              await tx`select hidden from public.form_settings
              where organization_id = ${c.organization_id} and form_key = (select form from public.supplier_document_types
                where organization_id = ${c.organization_id} and key = ${type_key})`
            )[0],
          ]);
          if (!file) return json({ error: "File not found." }, 404);
          const standard = type?.form ? STANDARD_FORMS[type.form as string] : undefined;
          if (!standard) return json({ error: "This document cannot be filled in online." }, 400);
          const form = withHidden(standard, (setting?.hidden as string[] | undefined) ?? []);
          const targets = prefillTargets(form);
          const read = await readFormAnswers({
            name: String(file.name),
            mime: (file.mime_type as string | null) ?? null,
            data: file.data as Buffer,
            formTitle: form.title,
            targets,
          });
          const proposals = read.answers.flatMap((a) => {
            const target = targets.find((t) => t.key === a.key);
            const value = target ? fitProposal(target, a.value) : null;
            return target && value !== null ? [{ key: target.key, value, quote: a.quote }] : [];
          });
          await asSystem(
            (tx) => tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${c.organization_id}, ${path}, ${`portal.${form.key}`}, ${read.documentType}, ${proposals.length > 0},
                      ${""}, ${tx.json({ proposals } as never)}, ${AI_MODEL}, ${user.id}, ${`${c.full_name} (supplier)`})`,
          );
          return json({ documentType: read.documentType, proposals });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          console.error("[api/form-prefill]", e instanceof Error ? e.message : String(e));
          return json({ error: "The document could not be read. Try again." }, 500);
        }
      },
    },
  },
});
