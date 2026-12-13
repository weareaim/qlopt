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

/** One storage interface for every module. Demo mode (DemoRepo) and Postgres (PgRepo) implement the same contract. */
export interface Repo {
  list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, row: Partial<Tables[T]>, actor: Actor): Promise<Tables[T]>;
  update<T extends TableName>(table: T, id: ID, patch: Partial<Tables[T]>, actor: Actor): Promise<Tables[T]>;
  remove<T extends TableName>(table: T, id: ID, actor: Actor): Promise<void>;
  auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]>;
  /** Stores a file under a folder (such as a document id) and returns its storage path. */
  uploadFile(folder: string, file: File): Promise<string>;
  /** A short-lived URL to show or download a stored file. */
  fileUrl(path: string): Promise<string>;
}

/** Largest file the app accepts (the storage bucket allows the same). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** A storage-safe file name that still reads like the original. */
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  const ext =
    dot > 0
      ? name
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
      : "";
  return `${base || "file"}${ext ? `.${ext}` : ""}`;
}

export function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Tables that get a human-readable number such as ACT-2026-014. */
export const NUMBER_PREFIX: Partial<Record<TableName, string>> = {
  actions: "ACT",
  complaints: "CMP",
  holds: "HLD",
  lab_results: "LAB",
  deliveries: "GIN",
  system_maintenance: "SO",
  qa_meetings: "QAMT",
  machine_validations: "MV",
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
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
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
