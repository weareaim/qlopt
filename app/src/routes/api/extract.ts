// Reads form input from an uploaded document with AI.
//   POST  /api/extract  { path, form, profile, fields, locale, today }  -> ExtractResult (values for one form)
//   POST  /api/extract  { mode: "classify", path, candidates, locale } -> ClassifyResult (which form fits)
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

const ReadSchema = z.object({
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

const ClassifySchema = z.object({
  mode: z.literal("classify"),
  path: z.string().min(1).max(500),
  candidates: z
    .array(
      z.object({
        form: z
          .string()
          .regex(/^[a-z.-]+$/)
          .max(60),
        entity: z.string().max(300),
        accepts: z.array(z.string().max(100)).min(1).max(20),
      }),
    )
    .min(1)
    .max(30),
  locale: z.enum(["en", "nl"]).default("nl"),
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

type Extract = typeof import("@/server/extract");

/** The uploaded file, read with the user's own rights. */
async function inboxFile(userId: string, path: string) {
  const { asUser } = await import("@/server/db");
  const [file] = await asUser(
    userId,
    (tx) => tx`select name, mime_type, data, organization_id from public.files where path = ${path}`,
  );
  return file;
}

/** Stores what was read, as the user; refused when they may not register records. */
async function store(
  userId: string,
  ex: Extract,
  row: {
    org: unknown;
    path: string;
    form: string;
    type: string;
    matches: boolean;
    reason: string;
    values: unknown;
  },
) {
  const { asUser } = await import("@/server/db");
  return asUser(userId, async (tx) => {
    const [me] =
      await tx`select full_name from public.people where user_id = ${userId} and organization_id = ${row.org as string} and active`;
    if (!me) throw new ex.ExtractError("No access", 403);
    const [r] = await tx`insert into public.ai_extractions
      (organization_id, file_path, form, document_type, matches, reason, "values", model, created_by, created_by_name)
      values (${row.org as string}, ${row.path}, ${row.form}, ${row.type}, ${row.matches}, ${row.reason},
              ${tx.json(row.values as never)}, ${ex.AI_MODEL}, ${userId}, ${me.full_name})
      returning id`;
    return String(r.id);
  });
}

function failed(e: unknown, ex: Extract) {
  if (e instanceof ex.ExtractError) return json({ error: e.message }, e.status);
  const msg = e instanceof Error ? e.message : String(e);
  const denied = /row-level security|No access/i.test(msg);
  if (!denied) console.error("[api/extract]", msg);
  return json(
    { error: denied ? "You may not register records." : "The document could not be read. Try again." },
    denied ? 403 : 500,
  );
}

const inInbox = (path: string) => path.split("/")[1] === "ai-inbox";

async function read(userId: string, raw: unknown) {
  const parsed = ReadSchema.safeParse(raw);
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const input = parsed.data;
  // Read from the inbox, or a supplier document that stays the document itself (dossier upload).
  if (!inInbox(input.path) && input.path.split("/")[1] !== "supplier-documents")
    return json({ error: "Invalid file." }, 400);
  const ex = await import("@/server/extract");
  try {
    const file = await inboxFile(userId, input.path);
    if (!file) return json({ error: "File not found." }, 404);
    const result = await ex.readDocument({
      name: String(file.name),
      mime: (file.mime_type as string | null) ?? null,
      data: file.data as Buffer,
      fields: input.fields,
      profile: input.profile,
      locale: input.locale,
      today: input.today ?? new Date().toISOString().slice(0, 10),
    });
    const id = await store(userId, ex, {
      org: file.organization_id,
      path: input.path,
      form: input.form,
      type: result.documentType,
      matches: result.matches,
      reason: result.reason,
      values: result.values,
    });
    return json({
      id,
      path: input.path,
      fileName: String(file.name),
      mime: (file.mime_type as string | null) ?? null,
      size: (file.data as Buffer).length,
      ...result,
    });
  } catch (e) {
    return failed(e, ex);
  }
}

async function classify(userId: string, raw: unknown) {
  const parsed = ClassifySchema.safeParse(raw);
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const input = parsed.data;
  if (!inInbox(input.path)) return json({ error: "Invalid file." }, 400);
  const ex = await import("@/server/extract");
  try {
    const file = await inboxFile(userId, input.path);
    if (!file) return json({ error: "File not found." }, 404);
    const result = await ex.classifyDocument({
      name: String(file.name),
      mime: (file.mime_type as string | null) ?? null,
      data: file.data as Buffer,
      candidates: input.candidates,
      locale: input.locale,
    });
    const id = await store(userId, ex, {
      org: file.organization_id,
      path: input.path,
      form: "inbox",
      type: result.documentType,
      matches: result.form !== null,
      reason: result.reason,
      values: { form: result.form, reference: result.reference },
    });
    return json({ id, path: input.path, fileName: String(file.name), ...result });
  } catch (e) {
    return failed(e, ex);
  }
}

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
        const raw = await request.json().catch(() => null);
        const mode = raw && typeof raw === "object" ? (raw as { mode?: unknown }).mode : undefined;
        return mode === "classify" ? classify(user.id, raw) : read(user.id, raw);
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
