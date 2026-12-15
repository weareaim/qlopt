// Draait één keer bij het starten van de server: migraties en accounts. Instellingen uit de omgeving:
//   DATABASE_URL       Postgres (Cubli zet die bij het koppelen van de database)
//   USERS              accounts, gescheiden door ';', elk als e-mail|Naam|Initialen
//                      bijv. "michiel@x.nl|Michiel|MD;maarten@x.nl|Maarten|MV"
//   APP_DB_DATABASE_URL  de app-database (Cubli zet die bij het koppelen van app-db). Dan loggen
//                      jullie in met het wachtwoord van de Qlopt-app en is INITIAL_PASSWORD niet nodig.
//   INITIAL_PASSWORD   alleen zonder app-database (lokaal): startwachtwoord voor accounts zonder
//                      wachtwoord; bij de eerste inlog kiest ieder een eigen wachtwoord.
//   RESET_2FA          optioneel, initialen (bijv. "MV"): tweestaps van dat account opnieuw instellen
//                      bij de volgende inlog (telefoon kwijt). Daarna weghalen.
import { db } from "./db";
import { migrate } from "./migrate";
import { hashPassword, normalizeEmail } from "./auth";
import { appLoginEnabled } from "./app-login";

let started: Promise<void> | undefined;

export function ensureStarted(): Promise<void> {
  if (!started) {
    started = start().catch((e) => {
      started = undefined;
      console.error("[startup] failed:", e instanceof Error ? e.message : String(e));
      throw e;
    });
  }
  return started;
}

export function parseUsers(raw: string | undefined): { email: string; name: string; initials: string }[] {
  return (raw ?? "")
    .split(";")
    .map((part) => part.split("|").map((s) => s.trim()))
    .filter((p) => p.length === 3 && p.every(Boolean) && p[0].includes("@"))
    .map(([email, name, initials]) => ({ email: normalizeEmail(email), name, initials: initials.toUpperCase() }));
}

async function start() {
  if (!process.env.DATABASE_URL) {
    console.warn("[startup] DATABASE_URL is not set");
    return;
  }
  const applied = await migrate();
  if (applied.length) console.log("[startup] migrations applied:", applied.join(", "));

  const sql = db();
  for (const u of parseUsers(process.env.USERS)) {
    await sql`insert into users (email, name, initials) values (${u.email}, ${u.name}, ${u.initials})
      on conflict (initials) do update set email = excluded.email, name = excluded.name`;
  }
  if (appLoginEnabled()) console.log("[startup] inloggen met het wachtwoord van de Qlopt-app");
  const initial = process.env.INITIAL_PASSWORD;
  if (!appLoginEnabled() && initial && initial.length >= 12) {
    const missing = await sql`select id from users where password_hash is null`;
    for (const row of missing) {
      await sql`update users set password_hash = ${await hashPassword(initial)}, must_change_password = true
        where id = ${row.id} and password_hash is null`;
    }
  }
  const reset = process.env.RESET_2FA?.trim().toUpperCase();
  if (reset) {
    await sql`update users set totp_secret = null, totp_pending = null, totp_last_step = null
      where initials = ${reset}`;
    console.log("[startup] tweestaps opnieuw in te stellen voor", reset);
  }
}
