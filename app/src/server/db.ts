// Postgres access for the server. Never import in client code.
//
// The app uses one database user, the owner of the tables. Row level security is forced on the
// business tables (db/migrations/0010_single_user_rls.sql), so the policies apply to it as well:
//   * a user request runs in its own transaction with the user's id in request.jwt.claim.sub, so the
//     policies and workflow triggers decide what the user may see and do, as they did on Supabase;
//   * the quality agent marks its transactions as service role (triggers keep it from deciding);
//   * server housekeeping (import, linking logins) marks its transactions as system.
import postgres from "postgres";

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;

let _sql: Sql | undefined;

export function db(): Sql {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      idle_timeout: 30,
      onnotice: () => {},
      // Rows go to the browser as JSON built by Postgres (to_jsonb), so no type parsing is needed here.
    });
  }
  return _sql;
}

/** Runs fn in a transaction as the signed-in user; RLS applies. */
export async function asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await db().begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub', ${userId}, true)`;
    return fn(tx);
  })) as T;
}

/**
 * Runs fn as a supplier contact working for one chosen customer (supplier_contacts.id).
 * The portal policies only answer when that contact belongs to userId (0018_portal_multiple_customers.sql).
 */
export async function asPortal<T>(userId: string, contactId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await db().begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub', ${userId}, true)`;
    await tx`select set_config('app.portal_contact', ${contactId}, true)`;
    return fn(tx);
  })) as T;
}

/** Runs fn in a transaction as the quality agent (service role); triggers keep it from deciding. */
export async function asService<T>(actor: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await db().begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`;
    await tx`select set_config('app.actor', ${actor}, true)`;
    return fn(tx);
  })) as T;
}

/** Runs fn in a transaction as the server itself (import, linking logins): every row is reachable. */
export async function asSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await db().begin(async (tx) => {
    await tx`select set_config('app.system', 'on', true)`;
    return fn(tx);
  })) as T;
}
