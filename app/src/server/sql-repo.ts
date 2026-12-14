// Server-side Repo on Postgres. Never import in client code.
// Rows are built by Postgres with to_jsonb and written with jsonb_populate_record, so values reach
// the browser in the same JSON shape as before (numbers, ISO dates, arrays, jsonb) and Postgres
// does the type conversion on the way in. Identifiers are checked and quoted; values are parameters.
import type { AuditEntry, ID, TableName, Tables } from "@/domain/types";
import type { Actor, ListOptions, Repo } from "@/data/repo";
import type { Tx } from "./db";

export const TABLES: readonly TableName[] = [
  "organizations",
  "roles",
  "people",
  "list_items",
  "control_points",
  "measurements",
  "limit_sets",
  "lab_results",
  "actions",
  "complaints",
  "holds",
  "suppliers",
  "deliveries",
  "equipment",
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
  "api_keys",
  "supplier_product_groups",
  "supplier_documents",
  "tasks",
  "document_categories",
  "documents",
  "document_versions",
  "findings",
  "agent_rules",
  "agent_runs",
];

export function assertTable(t: unknown): asserts t is TableName {
  if (typeof t !== "string" || !(TABLES as readonly string[]).includes(t)) throw new Error("Unknown table");
}

function assertColumn(c: string) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(c)) throw new Error(`Invalid column: ${c}`);
}

/** Columns the server sets itself, never taken from the caller. */
// Never sent to the browser: an API key is stored as a hash, and even that stays on the server.
const SECRET = "hash";
const SYSTEM_COLUMNS = new Set(["id", "organization_id", "created_at", "updated_at"]);
/** Logins are linked to people only by /api/people/login. */
const LOGIN_COLUMN = "user_id";

/** One transaction per call: run(fn) opens it (as user or as agent) and fn does the work. */
export type Runner = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

export class SqlRepo implements Repo {
  constructor(
    private organizationId: ID,
    private run: Runner,
  ) {}

  async list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]> {
    assertTable(table);
    return this.run(async (tx) => {
      let where = tx`t.organization_id = ${this.organizationId}`;
      for (const [k, v] of Object.entries(opts?.eq ?? {})) {
        assertColumn(k);
        where =
          v === null || v === undefined
            ? tx`${where} and t.${tx(k)} is null`
            : tx`${where} and to_jsonb(t) -> ${k} = ${tx.json(v as never)}::jsonb`;
      }
      let order = tx``;
      if (opts?.order) {
        const column = String(opts.order.column);
        assertColumn(column);
        order =
          opts.order.ascending === false
            ? tx`order by t.${tx(column)} desc nulls first`
            : tx`order by t.${tx(column)} asc nulls last`;
      }
      const [r] =
        await tx`select coalesce(jsonb_agg((to_jsonb(t) - ${SECRET}::text) ${order}), '[]'::jsonb) as rows
        from ${tx(table as string)} t where ${where}`;
      return r.rows as Tables[T][];
    });
  }

  async get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null> {
    assertTable(table);
    return this.run(async (tx) => {
      const [r] = await tx`select (to_jsonb(t) - ${SECRET}::text) as row from ${tx(table as string)} t
        where t.id = ${id} and t.organization_id = ${this.organizationId}`;
      return (r?.row as Tables[T]) ?? null;
    });
  }

  async insert<T extends TableName>(table: T, row: Partial<Tables[T]>, _actor: Actor): Promise<Tables[T]> {
    assertTable(table);
    if (table === "organizations") throw new Error("Organisations are created by an administrator");
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      assertColumn(k);
      if (table === "people" && k === LOGIN_COLUMN) continue;
      if (k !== "organization_id" && k !== "created_at" && k !== "updated_at") values[k] = v;
    }
    values.organization_id = this.organizationId;
    const cols = Object.keys(values);
    return this.run(async (tx) => {
      const [r] = await tx`insert into ${tx(table as string)} as t (${tx(cols)})
        select ${tx(cols)} from jsonb_populate_record(null::${tx(table as string)}, ${tx.json(values as never)}::jsonb)
        returning (to_jsonb(t) - ${SECRET}::text) as row`;
      return r.row as Tables[T];
    });
  }

  async update<T extends TableName>(
    table: T,
    id: ID,
    patch: Partial<Tables[T]>,
    _actor: Actor,
  ): Promise<Tables[T]> {
    assertTable(table);
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      assertColumn(k);
      if (table === "people" && k === LOGIN_COLUMN) continue;
      if (!SYSTEM_COLUMNS.has(k)) values[k] = v;
    }
    const cols = Object.keys(values);
    return this.run(async (tx) => {
      const [r] = cols.length
        ? await tx`update ${tx(table as string)} as t set (${tx(cols)}) =
            (select ${tx(cols)} from jsonb_populate_record(null::${tx(table as string)}, ${tx.json(values as never)}::jsonb))
            where t.id = ${id} and t.organization_id = ${this.organizationId}
            returning (to_jsonb(t) - ${SECRET}::text) as row`
        : await tx`select (to_jsonb(t) - ${SECRET}::text) as row from ${tx(table as string)} t
            where t.id = ${id} and t.organization_id = ${this.organizationId}`;
      if (!r) throw new Error("This record was not found, or you may not change it.");
      return r.row as Tables[T];
    });
  }

  async remove<T extends TableName>(table: T, id: ID, _actor: Actor): Promise<void> {
    assertTable(table);
    await this.run(
      (tx) =>
        tx`delete from ${tx(table as string)} where id = ${id} and organization_id = ${this.organizationId}`,
    );
  }

  async auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]> {
    assertTable(table);
    return this.run(async (tx) => {
      const [r] = await tx`select coalesce(jsonb_agg(to_jsonb(a) order by a.at desc), '[]'::jsonb) as rows
        from public.audit_log a
        where a.table_name = ${table} and a.row_id = ${rowId} and a.organization_id = ${this.organizationId}`;
      return r.rows as AuditEntry[];
    });
  }

  async uploadFile(): Promise<string> {
    throw new Error("Files are uploaded through /api/files");
  }

  async fileUrl(path: string): Promise<string> {
    return fileUrl(path);
  }
}

export function fileUrl(path: string): string {
  return `/api/files?path=${encodeURIComponent(path)}`;
}
