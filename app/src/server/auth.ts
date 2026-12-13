// Logins and sessions. Never import in client code.
//   * Passwords: scrypt with a random salt per user (node:crypto), compared in constant time.
//   * Sessions: a random token in an httpOnly cookie; the database keeps only its SHA-256 hash.
//   * Accounts are created by an administrator (/api/people/login), never by signing up.
import { randomBytes, scrypt as scryptCb, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";

const scrypt = promisify(scryptCb) as (
  pw: string,
  salt: Buffer,
  len: number,
  opts: object,
) => Promise<Buffer>;

export const SESSION_COOKIE = "qlopt_session";
export const SESSION_DAYS = 30;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  // Same work whether or not the account exists, so timing does not reveal accounts.
  const [kind, saltB64, hashB64] = (stored ?? "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$").split("$");
  if (kind !== "scrypt") return false;
  const expected = Buffer.from(hashB64 ?? "", "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), 64, SCRYPT);
  return stored != null && expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Checks email and password; returns the user id, or null. */
export async function checkLogin(email: string, password: string): Promise<string | null> {
  const [user] = await db()`select id, password_hash from auth.users where email = ${normalizeEmail(email)}`;
  const ok = await verifyPassword(password, (user?.password_hash as string | undefined) ?? null);
  return ok && user ? (user.id as string) : null;
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db()`insert into auth.sessions (token_hash, user_id, expires_at)
    values (${sha256(token)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}))`;
  // Housekeeping: expired sessions go.
  await db()`delete from auth.sessions where expires_at < now()`;
  return token;
}

/** The user behind a session token, or null when it is unknown or expired. */
export async function userForToken(
  token: string | undefined | null,
): Promise<{ id: string; email: string } | null> {
  if (!token) return null;
  const [row] = await db()`select u.id, u.email from auth.sessions s join auth.users u on u.id = s.user_id
    where s.token_hash = ${sha256(token)} and s.expires_at > now()`;
  return row ? { id: row.id as string, email: row.email as string } : null;
}

export async function endSession(token: string | undefined | null): Promise<void> {
  if (token) await db()`delete from auth.sessions where token_hash = ${sha256(token)}`;
}

/** Sets a password; ends the user's other sessions (a reset should lock out whoever had the old one). */
export async function setPassword(userId: string, password: string, keepToken?: string): Promise<void> {
  const hash = await hashPassword(password);
  await db().begin(async (tx) => {
    await tx`update auth.users set password_hash = ${hash}, updated_at = now() where id = ${userId}`;
    if (keepToken)
      await tx`delete from auth.sessions where user_id = ${userId} and token_hash <> ${sha256(keepToken)}`;
    else await tx`delete from auth.sessions where user_id = ${userId}`;
  });
}

// Password reset by email. The token goes out in the mail; only its hash is stored.
export const RESET_MINUTES = 60;

/**
 * Makes a reset token for the login with this email, or returns null when there is no such login.
 * Earlier tokens of that login stop working.
 */
export async function createResetToken(
  email: string,
  minutes = RESET_MINUTES,
): Promise<{ token: string; userId: string } | null> {
  const [user] = await db()`select id from auth.users where email = ${normalizeEmail(email)}`;
  if (!user) return null;
  const userId = user.id as string;
  const token = randomBytes(32).toString("base64url");
  await db().begin(async (tx) => {
    await tx`delete from auth.password_resets where user_id = ${userId} or expires_at < now()`;
    await tx`insert into auth.password_resets (token_hash, user_id, expires_at)
      values (${sha256(token)}, ${userId}, now() + make_interval(mins => ${minutes}))`;
  });
  return { token, userId };
}

/** True when the token is known and not expired (to show the form or say the link is spent). */
export async function resetTokenValid(token: string): Promise<boolean> {
  if (!token) return false;
  const [row] = await db()`select 1 from auth.password_resets
    where token_hash = ${sha256(token)} and expires_at > now()`;
  return Boolean(row);
}

/**
 * Sets a new password with a reset token. The token is used up, the login's other tokens and all
 * its sessions end. Returns the user id, or null when the token is unknown or expired.
 */
export async function resetPasswordWithToken(token: string, password: string): Promise<string | null> {
  if (!token) return null;
  const [row] = await db()`delete from auth.password_resets
    where token_hash = ${sha256(token)} and expires_at > now() returning user_id`;
  if (!row) return null;
  const userId = row.user_id as string;
  await setPassword(userId, password);
  await db()`delete from auth.password_resets where user_id = ${userId}`;
  return userId;
}

// Mail brake: at most 3 reset mails per email per hour (per server process).
const resetRequests = new Map<string, number[]>();
export function resetBlocked(email: string): boolean {
  const now = Date.now();
  const recent = (resetRequests.get(email) ?? []).filter((t) => now - t < 60 * 60_000);
  resetRequests.set(email, recent);
  if (recent.length >= 3) return true;
  recent.push(now);
  return false;
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function sessionCookieOptions(request: Request) {
  const secure =
    new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 24 * 3600 };
}

// Brute-force brake: at most 10 failed sign-ins per email per 15 minutes (per server process).
const failures = new Map<string, number[]>();
export function loginBlocked(email: string): boolean {
  const now = Date.now();
  const recent = (failures.get(email) ?? []).filter((t) => now - t < 15 * 60_000);
  failures.set(email, recent);
  return recent.length >= 10;
}
export function recordFailure(email: string): void {
  failures.set(email, [...(failures.get(email) ?? []), Date.now()]);
}
