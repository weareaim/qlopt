import type { AuditEntry, ID, TableName, Tables } from "@/domain/types";
import { repoCall } from "./server-fns";
import { MAX_FILE_BYTES, type Actor, type ListOptions, type Repo } from "./repo";

/**
 * Browser side of the Postgres backend. Each call goes to the server (src/data/server-fns.ts), which
 * runs it as the signed-in user: row level security scopes every query to the user's organisation,
 * numbering and the audit trail are handled by database triggers (see db/migrations).
 */
export class PgRepo implements Repo {
  constructor(private organizationId: ID) {}

  private async call<R>(data: Parameters<typeof repoCall>[0]["data"]): Promise<R> {
    const { json } = await repoCall({ data });
    return JSON.parse(json) as R;
  }

  list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]> {
    return this.call({ op: "list", table, opts: opts as never });
  }
  get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null> {
    return this.call({ op: "get", table, id });
  }
  insert<T extends TableName>(table: T, row: Partial<Tables[T]>, _actor: Actor): Promise<Tables[T]> {
    return this.call({ op: "insert", table, row: row as Record<string, unknown> });
  }
  update<T extends TableName>(
    table: T,
    id: ID,
    patch: Partial<Tables[T]>,
    _actor: Actor,
  ): Promise<Tables[T]> {
    return this.call({ op: "update", table, id, patch: patch as Record<string, unknown> });
  }
  async remove<T extends TableName>(table: T, id: ID, _actor: Actor): Promise<void> {
    await this.call({ op: "remove", table, id });
  }
  auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]> {
    return this.call({ op: "auditTrail", table, id: rowId });
  }

  async uploadFile(folder: string, file: File): Promise<string> {
    if (file.size > MAX_FILE_BYTES) throw new Error("This file is larger than 25 MB.");
    const form = new FormData();
    form.set("folder", folder);
    form.set("file", file);
    const res = await fetch("/api/files", { method: "POST", body: form, credentials: "same-origin" });
    const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
    if (!res.ok || !body.path) throw new Error(body.error ?? "The file could not be saved. Try again.");
    return body.path;
  }

  async fileUrl(path: string): Promise<string> {
    // Same origin: the session cookie goes along, and the server checks access on every request.
    void this.organizationId;
    return `/api/files?path=${encodeURIComponent(path)}`;
  }
}
