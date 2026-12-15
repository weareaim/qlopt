import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Building2, CalendarCheck, Clock, KanbanSquare, LogOut, Settings, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/app/wordmark";
import { useMe, useSignOut } from "@/app/session";

type NavItem = { to: string; label: string; icon: LucideIcon; mobile?: boolean };

// Verslagen en bestanden volgen in fase 4 en 5.
export const NAV: NavItem[] = [
  { to: "/", label: "Planning", icon: CalendarCheck, mobile: true },
  { to: "/team", label: "Team", icon: Users, mobile: true },
  { to: "/funnel", label: "Funnel", icon: KanbanSquare, mobile: true },
  { to: "/klanten", label: "Klanten", icon: Building2, mobile: true },
  { to: "/uren", label: "Uren", icon: Clock },
  { to: "/instellingen", label: "Instellingen", icon: Settings },
];

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded-[var(--radius-control)] bg-primary px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Naar de inhoud
      </a>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          {NAV.filter((item) => !item.mobile).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-label={item.label}
              className={cn(
                "flex size-10 items-center justify-center rounded-full",
                isActive(pathname, item.to) ? "bg-primary-tint text-primary" : "text-muted",
              )}
            >
              <item.icon className="size-5" />
            </Link>
          ))}
          <UserMenu compact />
        </div>
      </header>
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-surface md:flex">
        <div className="px-5 pb-6 pt-6">
          <Brand />
        </div>
        <nav aria-label="Hoofdmenu" className="flex flex-col gap-0.5 px-3">
          {NAV.map((item) => (
            <NavLink key={item.to} item={item} active={isActive(pathname, item.to)} />
          ))}
        </nav>
        <div className="mt-auto border-t border-line p-3">
          <UserMenu />
        </div>
      </aside>
      <div
        id="main"
        tabIndex={-1}
        className="min-w-0 flex-1 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] outline-none md:pb-0"
      >
        {children}
      </div>
      <nav
        aria-label="Hoofdmenu"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex h-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] border-t border-line bg-surface md:hidden"
      >
        {NAV.filter((item) => item.mobile).map((item) => {
          const active = isActive(pathname, item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium",
                active ? "text-primary" : "text-muted",
              )}
            >
              <item.icon className="size-5" strokeWidth={active ? 2.2 : 1.75} aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link to="/" className="inline-flex items-center gap-2 rounded-[6px]" aria-label="Naar je planning">
      <Wordmark className="h-[22px]" />
      <span className="rounded-full bg-primary-tint px-2 py-0.5 text-[12px] font-semibold text-primary">intern</span>
    </Link>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-[var(--radius-control)] px-3 text-[14.5px] font-medium",
        active ? "bg-primary-tint text-primary" : "text-foreground hover:bg-primary-tint/50",
      )}
    >
      <item.icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.75} aria-hidden />
      {item.label}
    </Link>
  );
}

function UserMenu({ compact }: { compact?: boolean }) {
  const me = useMe().data?.user;
  const signOut = useSignOut();
  if (!me) return null;
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-on-accent"
      >
        {me.initials}
      </span>
      {compact ? null : (
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{me.name}</div>
          <div className="truncate text-[12.5px] text-muted">{me.email}</div>
        </div>
      )}
      <button
        type="button"
        onClick={() => void signOut()}
        className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-primary-tint/60 hover:text-foreground"
        title="Uitloggen"
      >
        <LogOut className="size-[18px]" />
        <span className="sr-only">Uitloggen</span>
      </button>
    </div>
  );
}
