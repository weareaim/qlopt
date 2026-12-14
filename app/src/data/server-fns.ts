// Server functions the browser calls (TanStack Start RPC). The handlers run on the server only;
// server modules are imported inside them so they never reach the client bundle.
// Who you are comes from the httpOnly session cookie, never from the request body.
import { createServerFn } from "@tanstack/react-start";
import type { Person, TableName } from "@/domain/types";
import type { PortalChoice, PortalData, PortalSubmission } from "@/server/portal";

async function currentUser() {
  const { getCookie } = await import("@tanstack/react-start/server");
  const { SESSION_COOKIE, userForToken } = await import("@/server/auth");
  return userForToken(getCookie(SESSION_COOKIE));
}

async function requireUser() {
  const user = await currentUser();
  if (!user) throw new Error("Your session has expired. Sign in again.");
  return user;
}

const str = (v: unknown, max = 500) => (typeof v === "string" && v.length <= max ? v : "");

export const getSessionInfo = createServerFn({ method: "GET" }).handler(async () => {
  const user = await currentUser();
  if (!user) return { user: null, person: null as Person | null, contact: false };
  const { asUser } = await import("@/server/db");
  const person = await asUser(user.id, async (tx) => {
    const [r] =
      await tx`select to_jsonb(p) as row from public.people p where p.user_id = ${user.id} and p.active`;
    return (r?.row as Person) ?? null;
  });
  if (person) return { user, person, contact: false };
  // Not a member: perhaps a contact of one or more suppliers, who gets the supplier portal.
  const { portalChoices } = await import("@/server/portal");
  return { user, person: null, contact: (await portalChoices(user.id)).length > 0 };
});

export const signIn = createServerFn({ method: "POST" })
  .validator((d: { email: string; password: string }) => ({
    email: str(d?.email, 320),
    password: str(d?.password, 200),
  }))
  .handler(async ({ data }) => {
    const { getRequest, setCookie } = await import("@tanstack/react-start/server");
    const auth = await import("@/server/auth");
    const email = auth.normalizeEmail(data.email);
    if (!email || !data.password) return { error: "Enter your email address and password." };
    if (auth.loginBlocked(email)) return { error: "Too many attempts. Try again in 15 minutes." };
    const userId = await auth.checkLogin(email, data.password);
    if (!userId) {
      auth.recordFailure(email);
      return { error: "Invalid email address or password." };
    }
    const token = await auth.createSession(userId);
    setCookie(auth.SESSION_COOKIE, token, auth.sessionCookieOptions(getRequest()));
    return { error: null };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { getCookie, deleteCookie } = await import("@tanstack/react-start/server");
  const auth = await import("@/server/auth");
  await auth.endSession(getCookie(auth.SESSION_COOKIE));
  deleteCookie(auth.SESSION_COOKIE, { path: "/" });
  return { ok: true };
});

/** Changes your own password. Asks for the current one, so nobody can take over a session left open. */
export const changeOwnPassword = createServerFn({ method: "POST" })
  .validator((d: { current: string; password: string }) => ({
    current: str(d?.current, 200),
    password: str(d?.password, 200),
  }))
  .handler(async ({ data }) => {
    if (data.password.length < 8 || data.password.length > 72) return { error: "invalid" };
    const user = await requireUser();
    const { getCookie } = await import("@tanstack/react-start/server");
    const auth = await import("@/server/auth");
    // Same brake as signing in: wrong current passwords count as failed sign-ins.
    if (auth.loginBlocked(auth.normalizeEmail(user.email))) return { error: "blocked" };
    if ((await auth.checkLogin(user.email, data.current)) !== user.id) {
      auth.recordFailure(auth.normalizeEmail(user.email));
      return { error: "wrong_current" };
    }
    if (data.current === data.password) return { error: "same" };
    await auth.setPassword(user.id, data.password, getCookie(auth.SESSION_COOKIE));
    return { error: null };
  });

/**
 * Forgot password: mails a reset link when a login with this email exists. The answer is the same
 * either way, so the form does not reveal which addresses have an account.
 * The link's address comes from APP_URL (or Cubli's CUBLI_URL), never from the request's Host
 * header, so a forged request cannot send a victim a link to another site.
 */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((d: { email: string }) => ({ email: str(d?.email, 320) }))
  .handler(async ({ data }) => {
    const auth = await import("@/server/auth");
    const email = auth.normalizeEmail(data.email);
    if (!email.includes("@")) return { error: "Enter your email address." };
    if (auth.resetBlocked(email)) return { error: null };
    try {
      const reset = await auth.createResetToken(email);
      if (!reset) return { error: null };
      const { asSystem } = await import("@/server/db");
      const { sendMail, passwordResetMail } = await import("@/server/mail");
      const [person] = await asSystem(
        (tx) => tx`select full_name, locale from public.people where user_id = ${reset.userId}
          union all select full_name, locale from public.supplier_contacts where user_id = ${reset.userId}
          limit 1`,
      );
      const { getRequest } = await import("@tanstack/react-start/server");
      const base = (process.env.APP_URL || process.env.CUBLI_URL || new URL(getRequest().url).origin).replace(
        /\/+$/,
        "",
      );
      await sendMail(
        passwordResetMail({
          to: email,
          name: (person?.full_name as string | undefined)?.split(" ")[0] ?? null,
          link: `${base}/?reset=${encodeURIComponent(reset.token)}`,
          minutes: auth.RESET_MINUTES,
          locale: (person?.locale as string | null | undefined) ?? null,
        }),
      );
    } catch (e) {
      console.error("[password-reset]", e instanceof Error ? e.message : String(e));
      return { error: "The mail could not be sent. Try again later or ask your administrator." };
    }
    return { error: null };
  });

export const checkResetToken = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => ({ token: str(d?.token, 200) }))
  .handler(async ({ data }) => {
    const auth = await import("@/server/auth");
    return { valid: await auth.resetTokenValid(data.token) };
  });

/** Sets a new password with the token from the mail and signs the person in. */
export const resetPassword = createServerFn({ method: "POST" })
  .validator((d: { token: string; password: string }) => ({
    token: str(d?.token, 200),
    password: str(d?.password, 200),
  }))
  .handler(async ({ data }) => {
    if (data.password.length < 8 || data.password.length > 72)
      return { error: "Use a password of at least 8 characters." };
    const auth = await import("@/server/auth");
    const userId = await auth.resetPasswordWithToken(data.token, data.password);
    if (!userId) return { error: "This link has expired or was already used. Request a new one." };
    const { getRequest, setCookie } = await import("@tanstack/react-start/server");
    const token = await auth.createSession(userId);
    setCookie(auth.SESSION_COOKIE, token, auth.sessionCookieOptions(getRequest()));
    return { error: null };
  });

/** Gives the organisation the standard set for supplier management when it has none (idempotent). */
export const ensureSupplierSetup = createServerFn({ method: "POST" }).handler(async () => {
  const user = await requireUser();
  const { asUser } = await import("@/server/db");
  const [me] = await asUser(
    user.id,
    (tx) => tx`select organization_id from public.people where user_id = ${user.id} and active limit 1`,
  );
  if (!me) return { ok: false };
  const { installSupplierStandard } = await import("@/server/supplier-setup");
  await installSupplierStandard(String(me.organization_id));
  return { ok: true };
});

// ---------------------------------------------------------------------------
// Supplier portal
// ---------------------------------------------------------------------------

/** The dossier of the signed-in contact's supplier, or null when the login is no (active) contact. */
export const getPortalData = createServerFn({ method: "GET" })
  .validator((d: { contactId: string }) => ({ contactId: str(d?.contactId, 64) }))
  .handler(async ({ data: input }) => {
    const user = await requireUser();
    const { portalData } = await import("@/server/portal");
    const data: PortalData | null = await portalData(user.id, input.contactId);
    return { json: JSON.stringify(data) };
  });

/** The customers a signed-in contact works for (the choice screen). */
export const getPortalChoices = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser();
  const { portalChoices } = await import("@/server/portal");
  const choices: PortalChoice[] = await portalChoices(user.id);
  return { json: JSON.stringify(choices) };
});

const dateOrNull = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const textOrNull = (v: unknown, max = 500) => {
  const t = str(v, max).trim();
  return t ? t : null;
};

/** Adds a version from the portal; it waits for review by the organisation. */
export const submitPortalDocument = createServerFn({ method: "POST" })
  .validator((d: PortalSubmission & { contactId: string }): PortalSubmission & { contactId: string } => ({
    contactId: str(d?.contactId, 64),
    type_key: str(d?.type_key, 100),
    article_id: textOrNull(d?.article_id, 64),
    file_path: str(d?.file_path, 600),
    file_name: str(d?.file_name, 255),
    mime_type: textOrNull(d?.mime_type, 200),
    size: typeof d?.size === "number" && Number.isFinite(d.size) ? Math.round(d.size) : null,
    valid_until: dateOrNull(d?.valid_until),
    scheme: textOrNull(d?.scheme, 200),
    issuer: textOrNull(d?.issuer, 200),
    note: textOrNull(d?.note, 2000),
  }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (!data.type_key || !data.file_path) return { error: "Choose the file first.", version: null };
    const { portalSubmit } = await import("@/server/portal");
    try {
      const { contactId, ...submission } = data;
      return { error: null, version: await portalSubmit(user.id, contactId, submission) };
    } catch (e) {
      console.error("[portal] submit", e instanceof Error ? e.message : String(e));
      return { error: "The document could not be saved. Try again.", version: null };
    }
  });

const MAX_FORM_JSON = 400_000;
/** Answers as sent by the browser: an object of strings or string lists. */
function answersOf(json: unknown): Record<string, string | string[]> {
  const raw = typeof json === "string" && json.length <= MAX_FORM_JSON ? JSON.parse(json) : {};
  const out: Record<string, string | string[]> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    // Keys with "_" are context the server sets itself.
    if (k.length > 200 || k.startsWith("_")) continue;
    if (typeof v === "string") out[k] = v.slice(0, 5000);
    else if (Array.isArray(v))
      out[k] = v
        .filter((x) => typeof x === "string")
        .map((x) => x.slice(0, 1000))
        .slice(0, 100);
  }
  return out;
}
const slotOf = (d: { type_key?: unknown; article_id?: unknown }) => ({
  type_key: str(d?.type_key, 100),
  article_id:
    typeof d?.article_id === "string" && /^[0-9a-f-]{36}$/i.test(d.article_id) ? d.article_id : null,
});

/** Keeps a form being filled in (portal). */
export const savePortalDraft = createServerFn({ method: "POST" })
  .validator(
    (d: { contactId: string; type_key: string; article_id: string | null; json: string; step: number }) => ({
      contactId: str(d?.contactId, 64),
      slot: slotOf(d),
      data: answersOf(d?.json),
      step: Number.isInteger(d?.step) && d.step >= 0 && d.step < 50 ? d.step : 0,
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { portalSaveDraft } = await import("@/server/portal");
    await portalSaveDraft(user.id, data.contactId, data.slot, data.data, data.step);
    return { ok: true };
  });

/** Submits a form filled in online (portal); checked again on the server. */
export const submitPortalForm = createServerFn({ method: "POST" })
  .validator((d: { contactId: string; type_key: string; article_id: string | null; json: string }) => ({
    contactId: str(d?.contactId, 64),
    slot: slotOf(d),
    data: answersOf(d?.json),
  }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { portalSubmitForm } = await import("@/server/portal");
    try {
      return { json: JSON.stringify(await portalSubmitForm(user.id, data.contactId, data.slot, data.data)) };
    } catch (e) {
      console.error("[portal] submit form", e instanceof Error ? e.message : String(e));
      return { json: JSON.stringify({ error: "The document could not be saved. Try again." }) };
    }
  });

/** Saves the company and contact details of the supplier (portal). */
export const savePortalProfile = createServerFn({ method: "POST" })
  .validator((d: { contactId: string; json: string }) => ({
    contactId: str(d?.contactId, 64),
    data: answersOf(d?.json),
  }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { portalSaveProfile } = await import("@/server/portal");
    return { json: JSON.stringify(await portalSaveProfile(user.id, data.contactId, data.data)) };
  });

const LISTERIA_KEYS = ["reduction", "heat", "infant", "frozen", "no_growth", "study"] as const;

export const answerPortalListeria = createServerFn({ method: "POST" })
  .validator((d: { contactId: string; articleId: string; key: string; value: boolean | null }) => {
    const key = LISTERIA_KEYS.find((k) => k === d?.key);
    if (!key) throw new Error("Invalid question");
    return {
      contactId: str(d?.contactId, 64),
      articleId: str(d?.articleId, 64),
      key,
      value: d?.value === true ? true : d?.value === false ? false : null,
    };
  })
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { portalAnswerListeria } = await import("@/server/portal");
    await portalAnswerListeria(user.id, data.contactId, data.articleId, data.key, data.value);
    return { ok: true };
  });

/** Invites a contact of a supplier to the portal, or sends the invitation again. */
export const inviteSupplierContact = createServerFn({ method: "POST" })
  .validator((d: { contactId: string }) => ({ contactId: str(d?.contactId, 64) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { getRequest } = await import("@tanstack/react-start/server");
    const { inviteContact, appBaseUrl } = await import("@/server/portal");
    const base = appBaseUrl(new URL(getRequest().url).origin)!;
    try {
      return await inviteContact(user.id, data.contactId, base);
    } catch (e) {
      console.error("[portal] invite", e instanceof Error ? e.message : String(e));
      return { error: "failed" as const };
    }
  });

export const setMyLocale = createServerFn({ method: "POST" })
  .validator((d: { locale: string }) => ({ locale: str(d?.locale, 5) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { asUser } = await import("@/server/db");
    await asUser(user.id, (tx) => tx`select public.set_my_locale(${data.locale})`);
    return { ok: true };
  });

type RepoOp =
  | {
      op: "list";
      table: string;
      opts?: { eq?: Record<string, unknown>; order?: { column: string; ascending?: boolean } };
    }
  | { op: "get"; table: string; id: string }
  | { op: "insert"; table: string; row: Record<string, unknown> }
  | { op: "update"; table: string; id: string; patch: Record<string, unknown> }
  | { op: "remove"; table: string; id: string }
  | { op: "auditTrail"; table: string; id: string };

/** Every data call from the Repo in the browser. RLS and the workflow triggers decide what is allowed. */
export const repoCall = createServerFn({ method: "POST" })
  .validator((d: RepoOp) => d)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { asUser } = await import("@/server/db");
    const { SqlRepo, TABLES } = await import("@/server/sql-repo");
    if (!(TABLES as readonly string[]).includes(data.table)) throw new Error("Unknown table");
    const table = data.table as TableName;
    const actor = { id: null, name: "", kind: "user" as const };
    // Sent as JSON text: rows are plain JSON built by Postgres.
    const result = await asUser(user.id, async (tx) => {
      const [me] = await tx`select organization_id from public.people where user_id = ${user.id} and active`;
      if (!me) throw new Error("You no longer have access to this organisation.");
      const repo = new SqlRepo(me.organization_id as string, (fn) => fn(tx));
      switch (data.op) {
        case "list":
          return repo.list(table, data.opts as never);
        case "get":
          return repo.get(table, str(data.id, 64));
        case "insert":
          return repo.insert(table, data.row as never, actor);
        case "update":
          return repo.update(table, str(data.id, 64), data.patch as never, actor);
        case "remove":
          await repo.remove(table, str(data.id, 64), actor);
          return null;
        case "auditTrail":
          return repo.auditTrail(table, str(data.id, 64));
        default:
          throw new Error("Unknown operation");
      }
    });
    return { json: JSON.stringify(result ?? null) };
  });
