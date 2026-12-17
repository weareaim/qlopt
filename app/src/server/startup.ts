// Runs once when the server starts: database migrations, the one-time data import, the first
// administrator's password and the hourly agent. Configuration comes from the environment:
//   DATABASE_URL              Postgres (Cubli sets it when the database is connected)
//   IMPORT_DATA               optional, one time: gzip+base64 JSON export of the old database;
//                             imported only into an empty database, then remove the variable
//   INITIAL_ADMIN_EMAIL,      optional: sets this login's password only while it has none,
//   INITIAL_ADMIN_PASSWORD    so the first administrator can sign in; remove afterwards
//   AGENT_SCHEDULE=off        optional: no hourly agent on this server
import { gunzipSync } from "node:zlib";
import { asSystem, db } from "./db";
import { migrate } from "./migrate";

let started: Promise<void> | undefined;

export function ensureStarted(): Promise<void> {
  if (!started) {
    started = start().catch((e) => {
      started = undefined; // try again on the next request
      console.error("[startup] failed:", e instanceof Error ? e.message : String(e));
      throw e;
    });
  }
  return started;
}

async function start() {
  if (!process.env.DATABASE_URL) {
    console.warn("[startup] DATABASE_URL is not set: the app cannot sign anyone in");
    return;
  }
  const applied = await migrate();
  if (applied.length) console.log("[startup] migrations applied:", applied.join(", "));
  await importOnce();
  // Self-healing: memberships follow people and roles (also after an import with triggers off).
  await asSystem((tx) => tx`select public.refresh_memberships(id) from public.organizations`);
  await initialAdminPassword();
  const { installSupplierStandard } = await import("./supplier-setup");
  await installSupplierStandard();
  const { installHandbook, refreshHandbookFiles } = await import("./handbook-setup");
  const added = await installHandbook();
  if (added) console.log("[startup] handbook documents added:", added);
  const refreshed = await refreshHandbookFiles();
  if (refreshed) console.log("[startup] handbook files brought up to date:", refreshed);
  const { startScheduler } = await import("./scheduler");
  startScheduler();
}

// Parents before children, so foreign keys hold.
const IMPORT_ORDER = [
  "organizations",
  "roles",
  "people",
  "list_items",
  "document_categories",
  "control_points",
  "limit_sets",
  "suppliers",
  "measurements",
  "lab_results",
  "actions",
  "complaints",
  "holds",
  "deliveries",
  "equipment",
  "tasks",
  "documents",
  "document_versions",
  "agent_rules",
  "findings",
  "agent_runs",
  "system_maintenance",
  "qa_meetings",
  "machine_validations",
  "machine_validation_signoffs",
  "hazard_methods",
  "product_groups",
  "hazards",
  "hazard_imports",
  "supplier_types",
  "supplier_document_types",
  "supplier_articles",
  "supplier_contacts",
  "form_drafts",
  "form_settings",
  "machine_validation_templates",
  "listeria_answers",
  "positions",
  "supplier_product_groups",
  "supplier_documents",
  "counters",
  "audit_log",
];

async function importOnce() {
  const raw = process.env.IMPORT_DATA;
  if (!raw) return;
  const [{ n }] = await asSystem((tx) => tx`select count(*)::int as n from public.organizations`);
  if (n > 0) {
    console.log("[import] database is not empty; IMPORT_DATA ignored (remove the variable)");
    return;
  }
  const data = JSON.parse(gunzipSync(Buffer.from(raw, "base64")).toString("utf8")) as {
    users: { id: string; email: string }[];
    tables: Record<string, Record<string, unknown>[]>;
  };
  const counts: Record<string, number> = {};
  await asSystem(async (tx) => {
    for (const u of data.users ?? [])
      await tx`insert into auth.users (id, email) values (${u.id}, ${u.email.trim().toLowerCase()}) on conflict do nothing`;
    for (const table of IMPORT_ORDER) {
      const rows = data.tables?.[table] ?? [];
      if (!rows.length) continue;
      // The rows are history: no numbering, seeding, guards or audit entries while loading them.
      const cols = Object.keys(rows[0]).filter(
        (c) => !(table === "organizations" && c === "organization_id"),
      );
      await tx`alter table ${tx(table)} disable trigger user`;
      await tx`insert into ${tx(table)} (${tx(cols)})
        select ${tx(cols)} from jsonb_populate_recordset(null::${tx(table)}, ${tx.json(rows as never)}::jsonb)`;
      await tx`alter table ${tx(table)} enable trigger user`;
      counts[table] = rows.length;
    }
  });
  console.log("[import] done:", JSON.stringify(counts), "- remove IMPORT_DATA now");
}

async function initialAdminPassword() {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD ?? "";
  if (!email || password.length < 8) return;
  const [user] = await db()`select id, password_hash from auth.users where email = ${email}`;
  if (!user || user.password_hash) return;
  const { setPassword } = await import("./auth");
  await setPassword(user.id as string, password);
  console.log("[startup] initial password set for the first administrator; remove INITIAL_ADMIN_PASSWORD");
}
