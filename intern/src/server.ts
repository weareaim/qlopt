// Server entry: bereidt de database één keer voor (migraties, accounts) en geeft elk verzoek
// door aan TanStack Start.
type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

function getServerEntry(): Promise<ServerEntry> {
  serverEntryPromise ??= import("@tanstack/react-start/server-entry").then(
    (m) => (m.default ?? m) as ServerEntry,
  );
  return serverEntryPromise;
}

const startup = import("./server/startup");
const prepare = () => startup.then((m) => m.ensureStarted()).catch(() => undefined); // logged in startup; retried next request

// Start preparing as soon as the server process loads, not only on the first request.
void prepare();

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    await prepare();
    const handler = await getServerEntry();
    return withSecurityHeaders(request, await handler.fetch(request, env, ctx));
  },
};

/**
 * Headers on every answer: no framing by other sites (clickjacking), no type sniffing, no full URLs to other sites,
 * and on https: stay on https. A header the route set itself stays.
 */
function withSecurityHeaders(request: Request, res: Response): Response {
  const headers = new Headers(res.headers);
  const set = (k: string, v: string) => headers.has(k) || headers.set(k, v);
  set("x-frame-options", "DENY");
  set("x-content-type-options", "nosniff");
  set("referrer-policy", "strict-origin-when-cross-origin");
  set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  // Intern: nooit in zoekmachines.
  set("x-robots-tag", "noindex, nofollow");
  const https =
    new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  if (https) set("strict-transport-security", "max-age=31536000");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
