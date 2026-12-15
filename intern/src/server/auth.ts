// Inloggen en sessies. Nooit in clientcode importeren.
//   * Wachtwoorden: scrypt met eigen salt per gebruiker, vergeleken in constante tijd (zoals in app/).
//   * Tweestaps (TOTP) is verplicht. Bij de eerste inlog krijgt de gebruiker een QR-code.
//   * Sessies: willekeurig token in een httpOnly-cookie; de database bewaart alleen de SHA-256.
//   * Accounts komen uit de variabele USERS (startup.ts); registreren kan niet.
//   * Met een gekoppelde app-database (app-login.ts) geldt het wachtwoord van de Qlopt-app;
//     zonder (lokaal) een eigen wachtwoord met startwachtwoord.
import { randomBytes, scrypt as scryptCb, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";
import { newSecret, otpauthUri, verifyCode } from "./totp";
import { appLoginEnabled, appPasswordHash } from "./app-login";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

export const SESSION_COOKIE = "qlopt_intern_session";
export const SESSION_DAYS = 14;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const PASSWORD_MIN = 12;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  // Zelfde rekenwerk of het account nu bestaat of niet, zodat de tijd niets verraadt.
  const [kind, saltB64, hashB64] = (stored ?? "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$").split("$");
  if (kind !== "scrypt") return false;
  const expected = Buffer.from(hashB64 ?? "", "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), 64, SCRYPT);
  return stored != null && expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type SessionUser = { id: string; email: string; name: string; initials: string };

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db()`insert into sessions (token_hash, user_id, expires_at)
    values (${sha256(token)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}))`;
  await db()`delete from sessions where expires_at < now()`;
  return token;
}

export async function userForToken(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;
  const [row] = await db()`select u.id, u.email, u.name, u.initials from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha256(token)} and s.expires_at > now() and u.active`;
  return (row as SessionUser | undefined) ?? null;
}

export async function endSession(token: string | undefined | null): Promise<void> {
  if (token) await db()`delete from sessions where token_hash = ${sha256(token)}`;
}

export function sessionCookieOptions(request: Request) {
  const secure =
    new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 24 * 3600 };
}

// Rem: hoogstens 8 mislukte pogingen per e-mailadres per 15 minuten (per serverproces).
const failures = new Map<string, number[]>();
export function loginBlocked(email: string): boolean {
  const now = Date.now();
  const recent = (failures.get(email) ?? []).filter((t) => now - t < 15 * 60_000);
  failures.set(email, recent);
  return recent.length >= 8;
}
export function recordFailure(email: string): void {
  failures.set(email, [...(failures.get(email) ?? []), Date.now()]);
}

export type SignInInput = { email: string; password: string; code?: string; newPassword?: string };
export type SignInResult =
  | { ok: true; token: string }
  | {
      ok: false;
      error: string | null;
      /** Welke velden het scherm nog moet tonen. */
      need?: { code: true; enroll?: { secret: string; qrSvg: string }; newPassword: boolean };
    };

/**
 * Eén stap voor het hele inloggen: wachtwoord, tweestapscode, en bij de eerste keer een eigen wachtwoord.
 * De code wordt pas verbruikt als alle gevraagde velden kloppen.
 */
export async function attemptSignIn(input: SignInInput): Promise<SignInResult> {
  const email = normalizeEmail(input.email);
  if (!email || !input.password) return { ok: false, error: "Vul je e-mailadres en wachtwoord in." };
  if (loginBlocked(email)) {
    console.warn(`[auth] te veel pogingen voor ${email}`);
    return { ok: false, error: "Te veel pogingen. Probeer het over 15 minuten opnieuw." };
  }

  const [user] = await db()`select id, email, password_hash, must_change_password, totp_secret, totp_pending,
    totp_last_step from users where email = ${email} and active`;
  const viaApp = appLoginEnabled();
  // Alleen accounts uit USERS; de app-database wordt alleen voor die e-mailadressen gelezen.
  const storedHash = user
    ? viaApp
      ? await appPasswordHash(email).catch((e) => {
          console.error("[auth] app-database niet bereikbaar:", e instanceof Error ? e.message : e);
          return null;
        })
      : ((user.password_hash as string | null) ?? null)
    : null;
  const passwordOk = await verifyPassword(input.password, storedHash);
  if (!user || !passwordOk) {
    // Reden in het serverlog (nooit naar de browser), om inlogproblemen te kunnen uitzoeken.
    const reason = !user ? "niet in USERS" : !storedHash ? (viaApp ? "geen account in de app" : "geen wachtwoord") : "wachtwoord klopt niet";
    console.warn(`[auth] inloggen mislukt voor ${email}: ${reason}`);
    recordFailure(email);
    return { ok: false, error: "E-mailadres of wachtwoord klopt niet." };
  }

  // Tweestaps: bij de eerste inlog een geheim aanbieden en bewaren tot de eerste juiste code.
  let enroll: { secret: string; qrSvg: string } | undefined;
  let secret = user.totp_secret as string | null;
  if (!secret) {
    let pending = user.totp_pending as string | null;
    if (!pending) {
      pending = newSecret();
      await db()`update users set totp_pending = ${pending} where id = ${user.id}`;
    }
    const QRCode = await import("qrcode");
    const qrSvg = await QRCode.toString(otpauthUri(pending, email), { type: "svg", margin: 1 });
    enroll = { secret: pending, qrSvg };
  }
  const need = { code: true as const, enroll, newPassword: !viaApp && Boolean(user.must_change_password) };

  if (!input.code) return { ok: false, error: null, need };
  if (need.newPassword) {
    const np = input.newPassword ?? "";
    if (np.length < PASSWORD_MIN || np.length > 200)
      return { ok: false, error: `Kies een wachtwoord van minstens ${PASSWORD_MIN} tekens.`, need };
    if (np === input.password) return { ok: false, error: "Kies een ander wachtwoord dan het startwachtwoord.", need };
  }

  const step = verifyCode(secret ?? enroll!.secret, input.code, (user.totp_last_step as number | null) ?? null);
  if (step == null) {
    console.warn(`[auth] tweestapscode klopt niet voor ${email}`);
    recordFailure(email);
    return { ok: false, error: "De code klopt niet. Gebruik de nieuwste code uit je app.", need };
  }

  if (!secret) {
    secret = enroll!.secret;
    await db()`update users set totp_secret = ${secret}, totp_pending = null where id = ${user.id}`;
  }
  await db()`update users set totp_last_step = ${step} where id = ${user.id}`;
  if (need.newPassword) {
    const hash = await hashPassword(input.newPassword!);
    await db()`update users set password_hash = ${hash}, must_change_password = false where id = ${user.id}`;
    await db()`delete from sessions where user_id = ${user.id}`;
  }
  return { ok: true, token: await createSession(user.id as string) };
}
