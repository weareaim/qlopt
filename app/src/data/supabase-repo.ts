import type { AuditEntry, ID, TableName, Tables } from "@/domain/types";
import { supabase } from "@/integrations/supabase/client";
import { randomId, safeFileName, type Actor, type ListOptions, type Repo } from "./repo";

/**
 * Supabase implementation. Row Level Security scopes every query to the user's organisation,
 * numbering and the audit trail are handled by database triggers (see supabase/migrations).
 */
export class SupabaseRepo implements Repo {
  /** Pass a client to run server-side (the scheduled agent uses the service-role client). */
  constructor(
    private organizationId: ID,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private client?: any,
  ) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private from(table: string): any {
    return (this.client ?? supabase).from(table);
  }

  async list<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>): Promise<Tables[T][]> {
    let q = this.from(table).select("*").eq("organization_id", this.organizationId);
    for (const [k, v] of Object.entries(opts?.eq ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v);
    if (opts?.order) q = q.order(opts.order.column, { ascending: opts.order.ascending ?? true });
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as Tables[T][];
  }

  async get<T extends TableName>(table: T, id: ID): Promise<Tables[T] | null> {
    const { data, error } = await this.from(table).select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Tables[T]) ?? null;
  }

  async insert<T extends TableName>(table: T, row: Partial<Tables[T]>, _actor: Actor): Promise<Tables[T]> {
    const { data, error } = await this.from(table)
      .insert({ ...row, organization_id: this.organizationId })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Tables[T];
  }

  async update<T extends TableName>(
    table: T,
    id: ID,
    patch: Partial<Tables[T]>,
    _actor: Actor,
  ): Promise<Tables[T]> {
    const clean = { ...patch } as Record<string, unknown>;
    delete clean.id;
    delete clean.organization_id;
    delete clean.created_at;
    delete clean.updated_at;
    const { data, error } = await this.from(table).update(clean).eq("id", id).select("*").single();
    if (error) throw new Error(error.message);
    return data as Tables[T];
  }

  async remove<T extends TableName>(table: T, id: ID, _actor: Actor): Promise<void> {
    const { error } = await this.from(table).delete().eq("id", id);
    if (error) throw new Error(error.message);
  }

  async auditTrail(table: TableName, rowId: ID): Promise<AuditEntry[]> {
    const { data, error } = await this.from("audit_log")
      .select("*")
      .eq("table_name", table)
      .eq("row_id", rowId)
      .order("at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as AuditEntry[];
  }

  async uploadFile(folder: string, file: File): Promise<string> {
    // First folder is the organisation: storage policies check membership on it.
    const path = `${this.organizationId}/${folder}/${randomId()}/${safeFileName(file.name)}`;
    const { error } = await (this.client ?? supabase).storage
      .from("documents")
      .upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (error) throw new Error(error.message);
    return path;
  }

  async fileUrl(path: string): Promise<string> {
    const { data, error } = await (this.client ?? supabase).storage
      .from("documents")
      .createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message ?? "No access to this file");
    return data.signedUrl as string;
  }
}
