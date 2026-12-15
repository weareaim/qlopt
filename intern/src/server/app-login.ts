// Inloggen met het account van de Qlopt-app (app.qlopt-kwaliteit.nl). Nooit in clientcode importeren.
// De CRM leest alleen het wachtwoord-hash van de drie accounts uit USERS in auth.users van de app-database;
// verder niets. Wachtwoord wijzigen of vergeten gaat via de app. Tweestaps blijft in de CRM.
// Cubli geeft een tweede gekoppelde Postgres zijn naam als voorvoegsel: APP_DB_DATABASE_URL.
import postgres from "postgres";

let _app: postgres.Sql | undefined;

export function appDatabaseUrl(): string | undefined {
  return process.env.APP_DATABASE_URL || process.env.APP_DB_DATABASE_URL || undefined;
}

export const appLoginEnabled = () => Boolean(appDatabaseUrl());

function appDb(): postgres.Sql {
  if (!_app) _app = postgres(appDatabaseUrl()!, { max: 2, idle_timeout: 30, onnotice: () => {} });
  return _app;
}

/** Het wachtwoord-hash van dit e-mailadres in de app, of null als de app het account niet kent. */
export async function appPasswordHash(email: string): Promise<string | null> {
  const [row] = await appDb()`select password_hash from auth.users where email = ${email}`;
  return (row?.password_hash as string | null | undefined) ?? null;
}
