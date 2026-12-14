// Reads form input from an uploaded document with AI.
//   POST  /api/extract  { path, form, profile, fields, locale, today } -> ExtractResult
//   PATCH /api/extract  { id, table, rowId, autoSaved }                 -> { ok }  (links it to the saved record)
// The file must already be uploaded through /api/files (folder ai-inbox). Access is checked by RLS.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const json = (body: unknown, status = 200) => Response.json(body, { status });

async function userOf(request: Request) {
  const auth = await import("@/server/auth");
  return auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
}

const FieldSchema = z.object({
  name: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/i)
    .max(60),
  label: z.string().max(200),
  type: z.enum(["text", "date", "email", "number", "textarea", "select", "switch"]),
  required: z.boolean().optional(),
  hint: z.string().max(500).optional(),
  options: z
    .array(z.object({ value: z.string().max(200), label: z.string().max(200) }))
    .max(500)
    .optional(),
});

const PostSchema = z.object({
  path: z.string().min(1).max(500),
  form: z.string().min(1).max(100),
  profile: z.object({
    entity: z.string().max(300),
    accepts: z.array(z.string().max(100)).min(1).max(20),
    instructions: z.string().max(2000).optional(),
    neverFill: z.array(z.string().max(60)).max(50).optional(),
    autoSave: z.boolean().optional(),
  }),
  fields: z.array(FieldSchema).min(1).max(60),
  locale: z.enum(["en", "nl"]).default("nl"),
  today: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const PatchSchema = z.object({
  id: z.string().uuid(),
  table: z
    .string()
    .regex(/^[a-z_]+$/)
    .max(60),
  rowId: z.string().uuid(),
  autoSaved: z.boolean().default(false),
});

export const Route = createFileRoute("/api/extract")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await userOf(request);
        if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
        {
          const { braked, AI_PER_HOUR, HOUR } = await import("@/server/brake");
          if (braked("ai", user.id, AI_PER_HOUR, HOUR))
            return json({ error: "Too many documents read in the last hour. Try again later." }, 429);
        }
        const parsed = PostSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid request." }, 400);
        const input = parsed.data;
        // Documents for this form are uploaded to the inbox, or as a supplier document (kept as the document itself).
        if (!["ai-inbox", "supplier-documents"].includes(input.path.split("/")[1] ?? ""))
          return json({ error: "Invalid file." }, 400);
        const { asUser } = await import("@/server/db");
        const { readDocument, ExtractError, AI_MODEL } = await import("@/server/extract");
        try {
          const [file] = await asUser(
            user.id,
            (tx) =>
              tx`select name, mime_type, data, organization_id from public.files where path = ${input.path}`,
          );
          if (!file) return json({ error: "File not found." }, 404);
          const read = await readDocument({
            name: String(file.name),
            mime: (file.mime_type as string | null) ?? null,
            data: file.data as Buffer,
            fields: input.fields,
            profile: input.profile,
            locale: input.locale,
            today: input.today ?? new Date().toISOString().slice(0, 10),
          });
          const id = await asUser(user.id, async (tx) => {
            const [me] =
              await tx`select full_name from public.people where user_id = ${user.id} and organization_id = ${file.organization_id} and active`;
            if (!me) throw new ExtractError("No access", 403);
            const [row] = await tx`insert into public.ai_extractions
              (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
              values (${file.organization_id}, ${input.path}, ${input.form}, ${read.documentType}, ${read.matches},
                      ${read.reason}, ${tx.json(read.values as never)}, ${AI_MODEL}, ${user.id}, ${me.full_name})
              returning id`;
            return String(row.id);
          });
          return json({ id, path: input.path, fileName: String(file.name), ...read });
        } catch (e) {
          if (e instanceof ExtractError) return json({ error: e.message }, e.status);
          const msg = e instanceof Error ? e.message : String(e);
          const denied = /row-level security|No access/i.test(msg);
          if (!denied) console.error("[api/extract]", msg);
          return json(
            {
              error: denied ? "You may not register records." : "The document could not be read. Try again.",
            },
            denied ? 403 : 500,
          );
        }
      },
      PATCH: async ({ request }) => {
        const user = await userOf(request);
        if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
        const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid request." }, 400);
        const { id, table, rowId, autoSaved } = parsed.data;
        const { asUser } = await import("@/server/db");
        try {
          await asUser(
            user.id,
            (tx) => tx`update public.ai_extractions
              set table_name = ${table}, row_id = ${rowId}, auto_saved = ${autoSaved}, linked_at = now()
              where id = ${id} and row_id is null`,
          );
          return json({ ok: true });
        } catch (e) {
          console.error("[api/extract] link", e instanceof Error ? e.message : String(e));
          return json({ error: "Could not link the document." }, 500);
        }
      },
    },
  },
});
