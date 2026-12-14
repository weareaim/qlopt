// Uploaded files, kept in public.files. Access is checked by row level security as the signed-in user.
//   POST /api/files            multipart: folder, file (portal: also contact)   -> { path }
//   GET  /api/files?path=...   the file (inline; ?download=1 as attachment)
import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) => Response.json(body, { status });

async function userOf(request: Request) {
  const auth = await import("@/server/auth");
  return auth.userForToken(auth.readCookie(request, auth.SESSION_COOKIE));
}

export const Route = createFileRoute("/api/files")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await userOf(request);
        if (!user) return json({ error: "Your session has expired. Sign in again." }, 401);
        {
          const { braked, UPLOADS_PER_HOUR, HOUR } = await import("@/server/brake");
          if (braked("upload", user.id, UPLOADS_PER_HOUR, HOUR))
            return json({ error: "Too many files uploaded in the last hour. Try again later." }, 429);
        }
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        const folder = String(form?.get("folder") ?? "");
        if (!(file instanceof File)) return json({ error: "No file received." }, 400);
        if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/.test(folder) || folder.length > 200)
          return json({ error: "Invalid folder." }, 400);
        const { MAX_FILE_BYTES, randomId, safeFileName } = await import("@/data/repo");
        if (file.size > MAX_FILE_BYTES) return json({ error: "This file is larger than 25 MB." }, 413);
        const { asUser } = await import("@/server/db");
        try {
          const path = await asUser(user.id, async (tx) => {
            let [me] =
              await tx`select organization_id from public.people where user_id = ${user.id} and active`;
            if (!me) {
              // A contact of a supplier uploads only into its own supplier's folder (also checked by RLS).
              // The chosen customer comes with the upload (form field "contact"); the policies check it again.
              const contactId = String(form?.get("contact") ?? "");
              if (!/^[0-9a-f-]{36}$/i.test(contactId)) throw new Error("No access");
              const [c] = await tx`select organization_id, supplier_id from public.supplier_contacts
                where id = ${contactId} and user_id = ${user.id} and active`;
              if (!c || folder !== `supplier-documents/${c.supplier_id}`) throw new Error("No access");
              await tx`select set_config('app.portal_contact', ${contactId}, true)`;
              me = c;
            }
            const p = `${me.organization_id}/${folder}/${randomId()}/${safeFileName(file.name)}`;
            const data = Buffer.from(await file.arrayBuffer());
            await tx`insert into public.files (path, organization_id, name, mime_type, size, data)
              values (${p}, ${me.organization_id}, ${file.name.slice(0, 255)}, ${file.type || null}, ${file.size}, ${data})`;
            return p;
          });
          return json({ path });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          const denied = /row-level security|No access/i.test(msg);
          if (!denied) console.error("[api/files]", msg);
          return json(
            { error: denied ? "You may not upload files here." : "The file could not be saved. Try again." },
            denied ? 403 : 500,
          );
        }
      },
      GET: async ({ request }) => {
        const user = await userOf(request);
        if (!user) return json({ error: "Sign in to view this file." }, 401);
        const url = new URL(request.url);
        const path = url.searchParams.get("path") ?? "";
        const { asUser } = await import("@/server/db");
        // In the supplier portal the chosen customer comes along (?contact=); the policies check it.
        const contact = url.searchParams.get("contact") ?? "";
        const [row] = await asUser(user.id, async (tx) => {
          if (/^[0-9a-f-]{36}$/i.test(contact))
            await tx`select set_config('app.portal_contact', ${contact}, true)`;
          return tx`select name, mime_type, data from public.files where path = ${path}`;
        });
        if (!row) return json({ error: "File not found." }, 404);
        // Only PDFs and plain images open inline; anything else (HTML, SVG, ...) downloads, so an
        // uploaded file can never run as a page of this app.
        const mime = ((row.mime_type as string) || "application/octet-stream").toLowerCase();
        const inlineOk = /^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(mime);
        const disposition = inlineOk && !url.searchParams.get("download") ? "inline" : "attachment";
        const name = String(row.name);
        return new Response(new Uint8Array(row.data as Buffer), {
          headers: {
            "content-type": inlineOk ? mime : "application/octet-stream",
            "content-disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
            "cache-control": "private, max-age=600",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
