// Postgres voor de server. Nooit in clientcode importeren.
// Drie vaste gebruikers met dezelfde rechten: elke server function controleert de sessie,
// de database zelf kent geen rijbeveiliging.
import postgres from "postgres";

export type Sql = postgres.Sql;

let _sql: Sql | undefined;

export function db(): Sql {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_SIZE ?? 5),
      idle_timeout: 30,
      onnotice: () => {},
      // Tijdstippen als ISO-tekst naar de browser; datums en bedragen worden in de SQL zelf omgezet.
      transform: { value: { from: (v: unknown) => (v instanceof Date ? v.toISOString() : v) } },
    });
  }
  return _sql;
}
