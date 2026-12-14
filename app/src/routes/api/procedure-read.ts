// Reads a purchasing procedure with AI and proposes supplier types and document types (setup wizard).
//   POST /api/procedure-read  { path } -> { id, documentType, matches, proposal }
// The file must be uploaded through /api/files (folder ai-inbox) by someone who may approve suppliers.
// Nothing is added here: QA chooses from the proposal. What was read is kept in ai_extractions.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/procedure-read")({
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
          .object({ path: z.string().min(1).max(600) })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success || parsed.data.path.split("/")[1] !== "ai-inbox")
          return json({ error: "Invalid file." }, 400);
        const { path } = parsed.data;
        const { asUser } = await import("@/server/db");
        const { readProcedure, ExtractError, AI_MODEL } = await import("@/server/extract");
        try {
          const check = await asUser(user.id, async (tx) => {
            const [file] =
              await tx`select name, mime_type, data, organization_id from public.files where path = ${path}`;
            if (!file) return null;
            const [me] = await tx`select full_name from public.people where user_id = ${user.id}
              and organization_id = ${file.organization_id} and active`;
            const [{ allowed }] =
              await tx`select public.has_permission(${file.organization_id}, 'suppliers.approve') as allowed`;
            return me && allowed ? { file, me } : { denied: true as const };
          });
          if (!check) return json({ error: "File not found." }, 404);
          if ("denied" in check) return json({ error: "You may not change the supplier settings." }, 403);
          const { file, me } = check;
          const read = await readProcedure({
            name: String(file.name),
            mime: (file.mime_type as string | null) ?? null,
            data: file.data as Buffer,
          });
          const id = await asUser(user.id, async (tx) => {
            const [row] = await tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${file.organization_id}, ${path}, ${"suppliers.procedure"}, ${read.documentType}, ${read.matches},
                      ${""}, ${tx.json(read.proposal as never)}, ${AI_MODEL}, ${user.id}, ${me.full_name})
              returning id`;
            return String(row.id);
          });
          return json({ id, ...read });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          console.error("[api/procedure-read]", e instanceof Error ? e.message : String(e));
          return json({ error: "The document could not be read. Try again." }, 500);
        }
      },
    },
  },
});
