// Reads a hazard analysis (G&R) that is not an Excel file with AI.
//   POST /api/hazard-import  { path } -> { id, documentType, matches, reason, lines }
// The file must already be uploaded through /api/files (folder hazard-analysis). Access is checked by RLS;
// what was read is kept in ai_extractions as evidence. Nothing is written to the register here.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const Route = createFileRoute("/api/hazard-import")({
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
          .object({ path: z.string().min(1).max(500) })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success || parsed.data.path.split("/")[1] !== "hazard-analysis")
          return json({ error: "Invalid file." }, 400);
        const { path } = parsed.data;
        const { asUser } = await import("@/server/db");
        const { readHazardTable, ExtractError, AI_MODEL } = await import("@/server/extract");
        try {
          const [file] = await asUser(
            user.id,
            (tx) => tx`select name, mime_type, data, organization_id from public.files where path = ${path}`,
          );
          if (!file) return json({ error: "File not found." }, 404);
          const read = await readHazardTable({
            name: String(file.name),
            mime: (file.mime_type as string | null) ?? null,
            data: file.data as Buffer,
          });
          const id = await asUser(user.id, async (tx) => {
            const [me] =
              await tx`select full_name from public.people where user_id = ${user.id} and organization_id = ${file.organization_id} and active`;
            if (!me) throw new ExtractError("No access", 403);
            const [row] = await tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${file.organization_id}, ${path}, ${"hazard-analysis.import"}, ${read.documentType}, ${read.matches},
                      ${read.reason}, ${tx.json({ lines: read.lines } as never)}, ${AI_MODEL}, ${user.id}, ${me.full_name})
              returning id`;
            return String(row.id);
          });
          return json({ id, ...read });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          const msg = e instanceof Error ? e.message : String(e);
          const denied = /row-level security|No access/i.test(msg);
          if (!denied) console.error("[api/hazard-import]", msg);
          return json(
            {
              error: denied
                ? "You may not change the HACCP register."
                : "The document could not be read. Try again.",
            },
            denied ? 403 : 500,
          );
        }
      },
    },
  },
});
