// Login management for administrators. Accounts are created by an administrator,
// never by signing up.
import { tr } from "@/lib/i18n";

export const ACCOUNT_MESSAGES: Record<string, string> = {
  unauthorized: "Your session has expired. Sign in again.",
  forbidden: "Only people who manage people and roles can do this.",
  invalid: "Use a password of at least 8 characters.",
  not_found: "This person was not found in your organisation.",
  inactive: "Activate this person first.",
  email_taken: "An account with this email already exists. Use another email address.",
  failed: "The login could not be saved. Try again.",
  wrong_current: "Your current password is not correct.",
  blocked: "Too many attempts. Try again in 15 minutes.",
  same: "Choose a password that differs from your current one.",
};

/** Creates a login for the person, or sets a new password. Returns an error message, or null. */
export async function setLoginPassword(personId: string, password: string): Promise<string | null> {
  try {
    const res = await fetch("/api/people/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ person_id: personId, password }),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string };
    if (res.ok && body.ok) return null;
    return tr(ACCOUNT_MESSAGES[body.code ?? "failed"] ?? ACCOUNT_MESSAGES.failed);
  } catch {
    return tr(ACCOUNT_MESSAGES.failed);
  }
}

/** Changes the signed-in person's own password. Returns an error message, or null. */
export async function changeOwnPassword(current: string, password: string): Promise<string | null> {
  if (password.length < 8) return tr(ACCOUNT_MESSAGES.invalid);
  const { changeOwnPassword: change } = await import("@/data/server-fns");
  try {
    const { error } = await change({ data: { current, password } });
    return error ? tr(ACCOUNT_MESSAGES[error] ?? ACCOUNT_MESSAGES.failed) : null;
  } catch {
    return tr(ACCOUNT_MESSAGES.failed);
  }
}

/** A readable temporary password: no look-alike characters. */
export function generatePassword(length = 14): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
