// Server entry: prepares the database once (migrations, hourly agent), then hands every request
// to TanStack Start.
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
    return handler.fetch(request, env, ctx);
  },
};
