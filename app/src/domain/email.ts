// Email addresses: one check for every form (app, portal, server), so an address accepted on screen is never
// refused on submit. Deliberately simple: something before @, a domain with a dot, no spaces. Mail servers do
// the rest; what we catch are the typos that make invitations and reminders bounce.

const EMAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()".]+(\.[^\s@,;<>()".]+)*\.[a-z]{2,}$/i;

/** Trimmed and in lower case, as we store it. */
export const normalizeEmail = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export const isEmail = (s: string | null | undefined) => EMAIL.test(normalizeEmail(s));

/** Common slips in the domain, with what was meant. */
const DOMAIN_FIXES: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.nl": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlook.con": "outlook.com",
  "outlok.com": "outlook.com",
  "live.nll": "live.nl",
  "ziggo.nll": "ziggo.nl",
  "kpnmail.nll": "kpnmail.nl",
};
const TLD_FIXES: Record<string, string> = { con: "com", cmo: "com", nll: "nl", nk: "nl", ocm: "com" };

/** A likely intended address when the domain looks mistyped (gmail.con → gmail.com), else null. */
export function emailSuggestion(s: string | null | undefined): string | null {
  const e = normalizeEmail(s);
  const at = e.lastIndexOf("@");
  if (at < 1) return null;
  const domain = e.slice(at + 1);
  const fixed =
    DOMAIN_FIXES[domain] ??
    (() => {
      const dot = domain.lastIndexOf(".");
      const tld = TLD_FIXES[domain.slice(dot + 1)];
      return dot > 0 && tld ? `${domain.slice(0, dot)}.${tld}` : null;
    })();
  return fixed ? `${e.slice(0, at)}@${fixed}` : null;
}
