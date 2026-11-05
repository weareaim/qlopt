import type { AuditEntry, ID, TableName, Tables } from "@/domain/types";

export interface Actor {
  id: ID | null;
  name: string;
  kind: "user" | "agent";
}

export interface ListOptions<T> {
  eq?: Partial<Record<keyof T & string, unknown>>;
  order?: { column: keyof T & string; ascending?: boolean };
}

/** One storage interface for every module. Demo mode and Supabase implement the same contract. */
export interface Repo {
  list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, row: Partial<Tables[T]>, actor: Actor): Promise<Tables[T]>;
  update<T extends TableName>(table: T, id: ID, patch: Partial<Tables[T]>, actor: Actor): Promise<Tables[T]>;
  remove<T extends TableName>(table: T, id: ID, actor: Actor): Promise<void>;
  auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]>;
}

/** Tables that get a human-readable number such as ACT-2026-014. */
export const NUMBER_PREFIX: Partial<Record<TableName, string>> = {
  actions: "ACT",
  complaints: "CMP",
  holds: "HLD",
  lab_results: "LAB",
  deliveries: "GIN",
};

export function sortRows<T>(rows: T[], column?: string, ascending = true): T[] {
  if (!column) return [...rows];
  const dir = ascending ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = (a as Record<string, unknown>)[column];
    const vb = (b as Record<string, unknown>)[column];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return String(va) < String(vb) ? -dir : String(va) > String(vb) ? dir : 0;
  });
}

export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (key === "updated_at") continue;
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      changes[key] = { from: before[key], to: after[key] };
  }
  return changes;
}
