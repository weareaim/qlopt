// Applies db/migrations/*.sql in name order, once each, at server start.
// The files are bundled into the server build, so the deploy needs no extra files.
import { db } from "./db";

const files = import.meta.glob("../../db/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export async function migrate(): Promise<string[]> {
  const sql = db();
  const applied: string[] = [];
  await sql.begin(async (tx) => {
    // One server at a time; others wait here and then find nothing left to do.
    await tx`select pg_advisory_xact_lock(hashtext('qlopt-migrations'))`;
    await tx`create table if not exists public.schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`;
    await tx`revoke all on public.schema_migrations from public`;
    const done = new Set((await tx`select name from public.schema_migrations`).map((r) => r.name as string));
    for (const path of Object.keys(files).sort()) {
      const name = path.split("/").pop()!;
      if (done.has(name)) continue;
      await tx.unsafe(files[path]);
      await tx`insert into public.schema_migrations (name) values (${name})`;
      applied.push(name);
    }
    // Some migrations grant on all tables in public; this one stays internal.
    await tx`revoke all on public.schema_migrations from public, anon, authenticated, service_role`;
  });
  return applied;
}
