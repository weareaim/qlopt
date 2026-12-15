// Reads a company website for "quick start" in the supplier portal (from Jan Posthumus' bronnen-lezen.ts).
// Only http(s) to a public address: every connection checks the address it actually connects to (also after a
// redirect), so a name that resolves to an internal address (DNS rebinding) is refused too. At most 3 redirects,
// 8 seconds and 1.5 MB per page, the home page plus up to three pages about contact, the company or quality.
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

const MAX_PAGE_BYTES = 1_500_000;
const MAX_TEXT = 60_000;

export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateAddress(v.slice(7));
  return (
    v === "::1" ||
    v === "::" ||
    v.startsWith("fc") ||
    v.startsWith("fd") ||
    v.startsWith("fe8") ||
    v.startsWith("fe9") ||
    v.startsWith("fea") ||
    v.startsWith("feb") ||
    v.startsWith("ff") ||
    v.startsWith("64:ff9b")
  );
}

/** A URL as typed ("www.bedrijf.nl") made into an https URL, or null when it is no web address. */
export function normaliseSite(raw: string): URL | null {
  const t = raw.trim();
  if (!t || t.length > 300) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    if (u.port && u.port !== "80" && u.port !== "443") return null;
    if (!/\./.test(u.hostname) || /(^localhost$|\.local$|\.internal$|\.localhost$)/i.test(u.hostname))
      return null;
    if (isIP(u.hostname) && privateAddress(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

/** DNS lookup that refuses internal addresses; used for the connection itself. */
export const safeLookup: typeof dnsLookup = ((host: string, opts: unknown, cb: unknown) => {
  const done = (typeof opts === "function" ? opts : cb) as (e: Error | null, a?: unknown, f?: number) => void;
  const options = (typeof opts === "object" && opts ? opts : {}) as { all?: boolean };
  dnsLookup(host, { all: true }, (err, addrs) => {
    if (err) return done(err);
    const list = addrs as { address: string; family: number }[];
    if (!list.length || list.some((a) => privateAddress(a.address)))
      return done(Object.assign(new Error("Address not allowed"), { code: "EACCES" }));
    if (options.all) return done(null, list);
    done(null, list[0].address, list[0].family);
  });
}) as typeof dnsLookup;

function get(
  u: URL,
): Promise<{ status: number; location: string | null; type: string; body: Buffer } | null> {
  return new Promise((resolve) => {
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(
      u,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: 8000,
        headers: { "user-agent": "Mozilla/5.0 (compatible; Qlopt supplier portal)", accept: "text/html" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location ?? null, type, body: Buffer.alloc(0) });
        }
        if (status !== 200 || !type.includes("text/html")) {
          res.resume();
          return resolve(null);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_PAGE_BYTES) {
            req.destroy();
            return resolve({ status, location: null, type, body: Buffer.concat(chunks) });
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, location: null, type, body: Buffer.concat(chunks) }));
        res.on("error", () => resolve(null));
      },
    );
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
    req.end();
  });
}

async function fetchPage(start: URL): Promise<{ url: URL; html: string } | null> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const checked = normaliseSite(url.toString());
    if (!checked) return null;
    const res = await get(checked);
    if (!res) return null;
    if (res.location) {
      try {
        url = new URL(res.location, checked);
      } catch {
        return null;
      }
      continue;
    }
    return { url: checked, html: res.body.toString("utf8") };
  }
  return null;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d{2,5});/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");

export const htmlText = (html: string) =>
  decode(
    html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<a\s[^>]*href="mailto:([^"?]+)[^>]*>/gi, " $1 ")
      .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/td|\/footer|\/address)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

/** Text of the home page and at most three relevant pages of the same site; empty when it cannot be read. */
export async function textFromWebsite(site: string): Promise<{ text: string; pages: number }> {
  const start = normaliseSite(site);
  if (!start) return { text: "", pages: 0 };
  const home = await fetchPage(start);
  if (!home) return { text: "", pages: 0 };
  const links = [...home.html.matchAll(/<a\s[^>]*href="([^"#]+)"/gi)]
    .map((m) => {
      try {
        return new URL(decode(m[1]), home.url);
      } catch {
        return null;
      }
    })
    .filter(
      (u): u is URL =>
        u !== null &&
        u.hostname === home.url.hostname &&
        /contact|over-ons|about|kwaliteit|quality|certific|impressum/i.test(u.pathname),
    )
    .map((u) => u.origin + u.pathname);
  const texts = [htmlText(home.html)];
  for (const link of [...new Set(links)].slice(0, 3)) {
    const page = await fetchPage(new URL(link));
    if (page) texts.push(htmlText(page.html));
  }
  return { text: texts.join("\n\n").slice(0, MAX_TEXT), pages: texts.length };
}
