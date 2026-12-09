// Postgres access for the server. Never import in client code.
//
// Every user request runs in its own transaction as role "authenticated" with the user's id in
// request.jwt.claim.sub, so the row level security policies and workflow triggers in
// db/migrations decide what the user may see and do, exactly as they did on Supabase.
// The quality agent runs as the database owner, marked as the service role for the triggers.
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
    await tx`set local role authenticated`;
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
