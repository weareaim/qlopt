import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Organization, Permission, Person, Role } from "@/domain/types";
import { isDemoMode } from "@/lib/mode";
import type { Actor, Repo } from "@/data/repo";
import { DemoRepo, getDemoRepo } from "@/data/demo-repo";
import { DEFAULT_ROLES } from "@/domain/permissions";
import type { PortalApi } from "@/modules/portal/api";
import { browserLocale, rememberLocale, setLocale, storedLocale, tr, type Locale } from "@/lib/i18n";

interface SessionState {
  status: "loading" | "signed_out" | "needs_organization" | "ready" | "portal";
  demo: boolean;
  repo: Repo | null;
  organization: Organization | null;
  me: Person | null;
  role: Role | null;
  permissions: Permission[];
  /** For a contact of a supplier: the supplier portal's data access. */
  portal?: PortalApi | null;
}

interface SessionApi extends SessionState {
  /** The UI language in effect. */
  locale: Locale;
  /** Change the UI language; saved on the person when signed in. */
  changeLocale: (locale: Locale) => Promise<void>;
  can: (p: Permission) => boolean;
  actor: Actor;
  signInDemo: (personId: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  resetDemo: () => void;
  refresh: () => Promise<void>;
}

const SessionContext = React.createContext<SessionApi | null>(null);
const DEMO_USER_KEY = "verity-demo-user";

function readDemoUser(): string | null {
  try {
    return window.localStorage.getItem(DEMO_USER_KEY);
  } catch {
    return null;
  }
}

async function loadContext(repo: Repo, match: (p: Person) => boolean) {
  const [orgs, people, roles] = await Promise.all([
    repo.list("organizations"),
    repo.list("people"),
    repo.list("roles"),
  ]);
  const me = people.find((p) => p.active && match(p)) ?? null;
  const organization = orgs[0] ?? null;
  const role =
    roles.find((r) => r.key === me?.role_key) ??
    (me ? ({ ...DEFAULT_ROLES.find((r) => r.key === me.role_key) } as Role) : null);
  return { organization, me, role, permissions: role?.permissions ?? [] };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const demo = isDemoMode();
  const queryClient = useQueryClient();
  const [state, setState] = React.useState<SessionState>({
    status: "loading",
    demo,
    repo: null,
    organization: null,
    me: null,
    role: null,
    permissions: [],
  });
  const [locale, setLocaleState] = React.useState<Locale>("en");
  const applyLocale = React.useCallback((l: Locale) => {
    setLocale(l);
    setLocaleState(l);
  }, []);

  // Before anyone signs in: the last choice on this device, or the browser's language.
  React.useEffect(() => {
    applyLocale(storedLocale() ?? browserLocale());
  }, [applyLocale]);

  // Signed in: the person's choice, else this device's last choice, else the organisation's language.
  React.useEffect(() => {
    if (state.status !== "ready") return;
    const l = state.me?.locale ?? storedLocale() ?? state.organization?.language ?? browserLocale();
    applyLocale(l);
    // Demo: the sample company follows the visitor's language, agent findings included.
    if (state.demo && state.organization && state.organization.language !== l)
      void changeLocaleRef.current?.(l);
  }, [state.status, state.demo, state.me?.locale, state.organization, applyLocale]);
  const changeLocaleRef = React.useRef<((l: Locale) => Promise<void>) | null>(null);

  const boot = React.useCallback(async () => {
    if (demo) {
      const repo = getDemoRepo();
      const userId = readDemoUser();
      if (!userId) {
        setState({
          status: "signed_out",
          demo,
          repo,
          organization: null,
          me: null,
          role: null,
          permissions: [],
        });
        return;
      }
      if (userId.startsWith("contact:")) {
        const { demoPortal } = await import("@/modules/portal/api");
        setState({
          status: "portal",
          demo,
          repo: null,
          organization: null,
          me: null,
          role: null,
          permissions: [],
          portal: demoPortal(repo, userId.slice("contact:".length)),
        });
        return;
      }
      const ctx = await loadContext(repo, (p) => p.id === userId);
      setState({ status: ctx.me ? "ready" : "signed_out", demo, repo, ...ctx });
      return;
    }
    const { getSessionInfo } = await import("@/data/server-fns");
    const { user, person, contact } = await getSessionInfo();
    const uid = user?.id;
    if (!uid) {
      setState({
        status: "signed_out",
        demo,
        repo: null,
        organization: null,
        me: null,
        role: null,
        permissions: [],
      });
      return;
    }
    // Membership decides the organisation; row level security limits every query to it.
    if (!person && contact) {
      const { serverPortal } = await import("@/modules/portal/api");
      setState({
        status: "portal",
        demo,
        repo: null,
        organization: null,
        me: null,
        role: null,
        permissions: [],
        portal: serverPortal,
      });
      return;
    }
    if (!person) {
      // Signed in, but not an active member of any organisation: no access until an administrator adds them.
      setState({
        status: "needs_organization",
        demo,
        repo: null,
        organization: null,
        me: null,
        role: null,
        permissions: [],
      });
      return;
    }
    const { PgRepo } = await import("@/data/pg-repo");
    const repo = new PgRepo(person.organization_id);
    const ctx = await loadContext(repo, (p) => p.user_id === uid);
    setState({ status: "ready", demo, repo, ...ctx });
  }, [demo]);

  React.useEffect(() => {
    void boot();
  }, [boot]);

  const api: SessionApi = React.useMemo(
    () => ({
      ...state,
      locale,
      changeLocale: async (l) => {
        rememberLocale(l);
        applyLocale(l);
        const me = state.me;
        if (!me) return;
        const orgFollows = state.demo && state.organization && state.organization.language !== l;
        if (me.locale === l && !orgFollows) return;
        if (state.demo && state.repo) {
          const repo = state.repo;
          const actor = { id: me.id, name: me.full_name, kind: "user" as const };
          await repo.update("people", me.id, { locale: l }, actor);
          // The demo is one company per browser: the agent follows the chosen language
          // and rewrites the texts of its open findings in it.
          if (state.organization && state.organization.language !== l) {
            await repo.update("organizations", state.organization.id, { language: l }, actor);
            const { retranslateOpenFindings } = await import("@/agent/run");
            await retranslateOpenFindings(repo);
            queryClient.clear();
            await boot();
            return;
          }
        } else {
          const { setMyLocale } = await import("@/data/server-fns");
          try {
            await setMyLocale({ data: { locale: l } });
          } catch {
            return;
          }
        }
        setState((s) => (s.me ? { ...s, me: { ...s.me, locale: l } } : s));
      },
      can: (p) => state.permissions.includes(p),
      actor: { id: state.me?.id ?? null, name: state.me?.full_name ?? "Unknown", kind: "user" },
      signInDemo: async (personId) => {
        try {
          window.localStorage.setItem(DEMO_USER_KEY, personId);
        } catch {
          /* ignore */
        }
        queryClient.clear();
        await boot();
      },
      signInWithPassword: async (email, password) => {
        const { signIn } = await import("@/data/server-fns");
        const { error } = await signIn({ data: { email, password } });
        if (error) return tr(error);
        await boot();
        return null;
      },
      signOut: async () => {
        if (demo) {
          try {
            window.localStorage.removeItem(DEMO_USER_KEY);
          } catch {
            /* ignore */
          }
        } else {
          const { signOut } = await import("@/data/server-fns");
          await signOut();
        }
        queryClient.clear();
        await boot();
      },
      resetDemo: () => {
        DemoRepo.reset();
        queryClient.clear();
        window.location.reload();
      },
      refresh: boot,
    }),
    [state, boot, demo, queryClient, locale, applyLocale],
  );

  changeLocaleRef.current = api.changeLocale;
  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

/** For screens that only render once signed in. */
export function useReadySession() {
  const s = useSession();
  if (!s.repo || !s.me || !s.organization) throw new Error("Session not ready");
  return s as SessionApi & { repo: Repo; me: Person; organization: Organization };
}
