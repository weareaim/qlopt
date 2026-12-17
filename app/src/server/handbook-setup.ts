// Gives every organisation the documents of the Qlopt example handbook, once: each document in the chapter
// of its number, with the file as version 0. No review cycle yet: version 0 is the current version, and
// how a customer manages versions is set up later, per customer. Runs as system at server start.
// A document whose code the organisation already has is left alone; after the first run
// (organizations.handbook_installed_at) nothing is added again, so a removed document stays removed.
import fs from "node:fs";
import path from "node:path";
import { HANDBOOK_DOCUMENTS, type HandbookDocument } from "@/domain/templates/handbook";
import { randomId, safeFileName } from "@/data/repo";
import { asSystem } from "./db";

/** Who the first version is from, in the version history. */
export const HANDBOOK_AUTHOR = "Qlopt";

export async function installHandbook(organizationId?: string): Promise<number> {
  let added = 0;
  const orgs = await asSystem(
    (tx) =>
      tx`select id from public.organizations where handbook_installed_at is null
        and (${organizationId ?? null}::uuid is null or id = ${organizationId ?? null}::uuid)`,
  );
  for (const { id: org } of orgs) {
    // One organisation per transaction: about 27 MB of files.
    await asSystem(async (tx) => {
      const chapters = new Map<number, string>(
        (await tx`select number, id from public.document_categories where organization_id = ${org}`).map(
          (c) => [c.number as number, c.id as string],
        ),
      );
      const existing = new Set(
        (await tx`select code from public.documents where organization_id = ${org}`).map((d) =>
          String(d.code).toLowerCase(),
        ),
      );
      for (const d of HANDBOOK_DOCUMENTS) {
        const category = chapters.get(d.chapter);
        if (!category || existing.has(d.code.toLowerCase())) continue;
        const data = await readBlueprint(d);
        const [doc] = await tx`insert into public.documents
            (organization_id, code, title, category_id, current_version, read_and_understood)
          values (${org}, ${d.code}, ${d.title}, ${category}, '0', false)
          returning id`;
        const filePath = `${org}/documents/${doc.id}/${randomId()}/${safeFileName(d.name)}`;
        await tx`insert into public.files (path, organization_id, name, mime_type, size, data)
          values (${filePath}, ${org}, ${d.name}, ${d.mime}, ${data.length}, ${data})`;
        await tx`insert into public.document_versions
            (organization_id, document_id, version, status, change_reason, file_name, storage_path, mime_type, file_size,
             submitted_by, submitted_at, approved_by, approved_at, authors)
          values (${org}, ${doc.id}, '0', 'approved', 'Voorbeeldhandboek Qlopt', ${d.name}, ${filePath}, ${d.mime}, ${data.length},
             ${HANDBOOK_AUTHOR}, now(), ${HANDBOOK_AUTHOR}, now(), ${[HANDBOOK_AUTHOR]})`;
        added++;
      }
      await tx`update public.organizations set handbook_installed_at = now() where id = ${org}`;
    });
  }
  return added;
}

/** The file of a handbook document: from blueprint/handbook/ in the repository, or bundled into the server build. */
async function readBlueprint(d: HandbookDocument): Promise<Buffer> {
  const onDisk = path.resolve(process.cwd(), "blueprint/handbook", d.file);
  if (fs.existsSync(onDisk)) return fs.readFileSync(onDisk);
  // Not a React hook: Nitro's storage layer, where the build keeps blueprint/handbook (vite.config.ts).
  const storage = await import("nitro/storage");
  const raw: unknown = await storage.useStorage("assets/handbook").getItemRaw(d.file);
  if (!raw) throw new Error(`Handbook file missing from the build: ${d.file}`);
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  if (raw instanceof ArrayBuffer) return Buffer.from(raw);
  throw new Error(`Handbook file unreadable: ${d.file}`);
}

/**
 * Brings the files of untouched handbook documents in step with blueprint/handbook/ after a text change
 * (17 December 2026: "directie" and "voedselveiligheidsteam"). Only version 0 from Qlopt that is still the
 * current version is replaced, in place: the handbook is not in use yet, so version and dates stay as they are.
 * A file whose size already matches is left alone, so this does nothing on later starts.
 */
export async function refreshHandbookFiles(): Promise<number> {
  let replaced = 0;
  for (const d of HANDBOOK_DOCUMENTS) {
    const rows = await asSystem(
      (tx) => tx`select f.path, v.id as version_id
        from public.documents doc
        join public.document_versions v on v.document_id = doc.id and v.version = '0'
        join public.files f on f.path = v.storage_path
        where doc.code = ${d.code} and doc.current_version = '0'
          and v.submitted_by = ${HANDBOOK_AUTHOR} and v.file_name = ${d.name} and f.size <> ${d.size}`,
    );
    if (!rows.length) continue;
    const data = await readBlueprint(d);
    if (data.length !== d.size) throw new Error(`Handbook file size differs from the list: ${d.file}`);
    await asSystem(async (tx) => {
      for (const r of rows) {
        await tx`update public.files set data = ${data}, size = ${data.length} where path = ${r.path}`;
        await tx`update public.document_versions set file_size = ${data.length} where id = ${r.version_id}`;
        replaced++;
      }
    });
  }
  return replaced;
}
