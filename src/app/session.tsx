import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Organization, Permission, Person, Role } from "@/domain/types";
import { isDemoMode } from "@/lib/mode";
import type { Actor, Repo } from "@/data/repo";
import { DemoRepo, getDemoRepo } from "@/data/demo-repo";
import { DEFAULT_ROLES } from "@/domain/permissions";

interface SessionState {
  status: "loading" | "signed_out" | "ready";
  demo: boolean;
  repo: Repo | null;
  organization: Organization | null;
  me: Person | null;
  role: Role | null;
  permissions: Permission[];
}

interface SessionApi extends SessionState {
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
      const ctx = await loadContext(repo, (p) => p.id === userId);
      setState({ status: ctx.me ? "ready" : "signed_out", demo, repo, ...ctx });
      return;
    }
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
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
    // Membership decides the organisation; RLS limits every query to it.
    const { data: person } = await supabase.from("people").select("*").eq("user_id", uid).maybeSingle();
    if (!person) {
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
    const { SupabaseRepo } = await import("@/data/supabase-repo");
    const repo = new SupabaseRepo(person.organization_id);
    const ctx = await loadContext(repo, (p) => p.user_id === uid);
    setState({ status: "ready", demo, repo, ...ctx });
  }, [demo]);

  React.useEffect(() => {
    void boot();
  }, [boot]);

  const api: SessionApi = React.useMemo(
    () => ({
      ...state,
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
        const { supabase } = await import("@/integrations/supabase/client");
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return error.message;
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
          const { supabase } = await import("@/integrations/supabase/client");
          await supabase.auth.signOut();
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
    [state, boot, demo, queryClient],
  );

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
