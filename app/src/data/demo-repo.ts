import type { AuditEntry, ID, TableName, Tables } from "@/domain/types";
import { buildSeed, DEMO_ORG_ID } from "./seed";
import {
  diff,
  NUMBER_PREFIX,
  randomId,
  safeFileName,
  sortRows,
  type Actor,
  type ListOptions,
  type Repo,
} from "./repo";
import { getDemoFile, putDemoFile } from "./demo-files";

const KEY = "verity-demo-v2";

type Store = { [K in TableName]: Tables[K][] } & {
  __audit: AuditEntry[];
  __counters: Record<string, number>;
};

function uid(): ID {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function load(): Store {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as Store;
    } catch {
      /* storage unavailable: fall back to a fresh seed */
    }
  }
  return buildSeed() as Store;
}

/** Browser-only store with seeded sample data. Every change is written to the audit trail. */
export class DemoRepo implements Repo {
  private store: Store;

  constructor() {
    this.store = load();
  }

  private persist() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.store));
    } catch {
      /* private mode: keep working in memory */
    }
  }

  static reset() {
    instance = null;
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  private rows<T extends TableName>(table: T): Tables[T][] {
    const s = this.store as unknown as Record<string, Tables[T][]>;
    if (!s[table]) s[table] = [];
    return s[table];
  }

  private nextNumber(table: TableName): string | undefined {
    const prefix = NUMBER_PREFIX[table];
    if (!prefix) return undefined;
    const year = new Date().getFullYear();
    const key = `${prefix}-${year}`;
    const n = (this.store.__counters[key] ?? 0) + 1;
    this.store.__counters[key] = n;
    // System maintenance numbers put the year first: 2026-SO-001.
    if (table === "system_maintenance" || table === "qa_meetings" || table === "machine_validations")
      return `${year}-${prefix}-${String(n).padStart(3, "0")}`;
    return `${prefix}-${year}-${String(n).padStart(3, "0")}`;
  }

  private log(entry: Omit<AuditEntry, "id" | "organization_id" | "at">) {
    this.store.__audit.push({
      ...entry,
      id: uid(),
      organization_id: DEMO_ORG_ID,
      at: new Date().toISOString(),
    });
  }

  async list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]> {
    let rows = [...this.rows(table)];
    if (opts?.eq) {
      const entries = Object.entries(opts.eq);
      rows = rows.filter((r) =>
        entries.every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v),
      );
    }
    return sortRows(rows, opts?.order?.column, opts?.order?.ascending ?? true);
  }

  async get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null> {
    const row = this.rows(table).find((r) => r.id === id);
    return row ? { ...row } : null;
  }

  async insert<T extends TableName>(table: T, row: Partial<Tables[T]>, actor: Actor): Promise<Tables[T]> {
    const now = new Date().toISOString();
    const record = {
      ...row,
      id: row.id ?? uid(),
      organization_id: DEMO_ORG_ID,
      created_at: now,
      updated_at: now,
    } as Tables[T];
    const numbered = record as unknown as { number?: string };
    if (NUMBER_PREFIX[table] && !numbered.number) numbered.number = this.nextNumber(table);
    this.rows(table).push(record);
    this.log({
      table_name: table,
      row_id: record.id,
      action: "insert",
      changes: null,
      actor_id: actor.id,
      actor_name: actor.name,
      actor_kind: actor.kind,
    });
    this.persist();
    return record;
  }

  async update<T extends TableName>(
    table: T,
    id: ID,
    patch: Partial<Tables[T]>,
    actor: Actor,
  ): Promise<Tables[T]> {
    const rows = this.rows(table);
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) throw new Error("Record not found");
    const before = rows[i];
    const after = { ...before, ...patch, updated_at: new Date().toISOString() } as Tables[T];
    rows[i] = after;
    const changes = diff(
      before as unknown as Record<string, unknown>,
      after as unknown as Record<string, unknown>,
    );
    if (Object.keys(changes).length) {
      this.log({
        table_name: table,
        row_id: id,
        action: "update",
        changes,
        actor_id: actor.id,
        actor_name: actor.name,
        actor_kind: actor.kind,
      });
    }
    this.persist();
    return after;
  }

  async remove<T extends TableName>(table: T, id: ID, actor: Actor): Promise<void> {
    const s = this.store as unknown as Record<string, Tables[T][]>;
    s[table] = this.rows(table).filter((r) => r.id !== id);
    this.log({
      table_name: table,
      row_id: id,
      action: "delete",
      changes: null,
      actor_id: actor.id,
      actor_name: actor.name,
      actor_kind: actor.kind,
    });
    this.persist();
  }

  async auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]> {
    return this.store.__audit
      .filter((a) => a.table_name === table && a.row_id === rowId)
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  async uploadFile(folder: string, file: File): Promise<string> {
    const path = `${DEMO_ORG_ID}/${folder}/${randomId()}/${safeFileName(file.name)}`;
    await putDemoFile(path, file);
    return path;
  }

  async fileUrl(path: string): Promise<string> {
    const blob = await getDemoFile(path);
    if (!blob) throw new Error("This file is not stored in this browser");
    return URL.createObjectURL(blob);
  }
}

let instance: DemoRepo | null = null;

/** One shared store per browser tab, so every part of the app sees the same data. */
export function getDemoRepo(): DemoRepo {
  if (!instance) instance = new DemoRepo();
  return instance;
}
