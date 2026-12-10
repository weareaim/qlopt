import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Check, KeyRound, Languages, LogOut, Moon, RotateCcw, UserRound } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/app/wordmark";
import { ChangePasswordSheet } from "@/components/app/change-password";
import { DOCUMENTS, PLAN, PRIMARY, RECORDS, SETTINGS, TABS, type NavItem } from "@/app/nav";
import { useReadySession } from "@/app/session";
import { initials } from "@/lib/format";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { LOCALES, tr } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Switch } from "@/components/ui/switch";

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

function useOpenFindings() {
  const { repo } = useReadySession();
  return useQuery({
    queryKey: ["findings", "list", "open-count"],
    queryFn: async () => (await repo.list("findings", { eq: { status: "open" } })).length,
  });
}

function useVisible(items: NavItem[]) {
  const { organization } = useReadySession();
  return items.filter((i) => !i.module || organization.modules[i.module] !== false);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { organization } = useReadySession();
  const blocked = [...PRIMARY, ...DOCUMENTS, ...RECORDS, ...PLAN].find(
    (i) => i.module && organization.modules[i.module] === false && isActive(pathname, i.to),
  );
  return (
    <div className="min-h-dvh md:flex">
      <Sidebar pathname={pathname} />
      <div className="min-w-0 flex-1 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] md:pb-0">
        {blocked ? <ModuleOff label={blocked.label} /> : children}
      </div>
      <TabBar pathname={pathname} />
    </div>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  const { organization } = useReadySession();
  const primary = useVisible(PRIMARY);
  const documents = useVisible(DOCUMENTS);
  const records = useVisible(RECORDS);
  const plan = useVisible(PLAN);
  const open = useOpenFindings().data ?? 0;

  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="px-5 pb-5 pt-6">
        <Wordmark />
        <div className="mt-2 truncate pl-[38px] text-[12.5px] text-muted">{organization.name}</div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <NavGroup items={primary} pathname={pathname} badge={{ "/agent": open }} />
        {documents.length > 0 ? (
          <>
            <NavHeading>{tr("Documents")}</NavHeading>
            <NavGroup items={documents} pathname={pathname} />
          </>
        ) : null}
        <NavHeading>{tr("Records")}</NavHeading>
        <NavGroup items={records} pathname={pathname} />
        <NavHeading>{tr("Planning")}</NavHeading>
        <NavGroup items={plan} pathname={pathname} />
      </nav>
      <div className="border-t border-line px-3 py-3">
        <NavGroup items={[SETTINGS]} pathname={pathname} />
        <UserMenu />
      </div>
    </aside>
  );
}

function NavHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pb-1.5 pt-6 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
      {children}
    </div>
  );
}

function NavGroup({
  items,
  pathname,
  badge,
}: {
  items: NavItem[];
  pathname: string;
  badge?: Record<string, number>;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = isActive(pathname, item.to);
        const Icon = item.icon;
        const count = badge?.[item.to] ?? 0;
        return (
          <li key={item.to}>
            <Link
              to={item.to}
              className={cn(
                "flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-3 text-[14px] transition-colors",
                active
                  ? "bg-foreground/[0.06] font-medium text-foreground"
                  : "text-foreground/75 hover:bg-foreground/[0.04] hover:text-foreground",
              )}
            >
              <Icon
                className={cn("size-[18px]", active ? "text-foreground" : "text-muted")}
                strokeWidth={1.75}
              />
              <span className="flex-1">{item.label}</span>
              {count > 0 ? (
                <span className="num rounded-[5px] bg-bad-tint px-1.5 text-[11.5px] font-semibold text-bad">
                  {count}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function UserMenu() {
  const { me, role, demo, signOut, resetDemo, locale, changeLocale } = useReadySession();
  const [changing, setChanging] = React.useState(false);
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  return (
    <>
      <Dropdown>
        <DropdownTrigger className="mt-1 flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-left hover:bg-foreground/[0.04]">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary-tint text-[12px] font-semibold text-primary">
            {initials(me.full_name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium">{me.full_name}</span>
            <span className="block truncate text-[12.5px] text-muted">{role ? tr(role.name) : null}</span>
          </span>
        </DropdownTrigger>
        <DropdownContent align="start" side="top" className="w-56">
          <div className="flex items-center gap-2 px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-muted">
            <Languages className="size-3.5" />
            {tr("Language")}
          </div>
          {LOCALES.map((l) => (
            <DropdownItem key={l.value} onSelect={() => void changeLocale(l.value)}>
              <span className="flex-1">{l.label}</span>
              {locale === l.value ? <Check className="!text-primary" /> : null}
            </DropdownItem>
          ))}
          <DropdownSeparator />
          <DropdownItem
            onSelect={(e) => {
              e.preventDefault();
              setTheme(dark ? "light" : "dark");
            }}
          >
            <Moon />
            <span className="flex-1">{tr("Dark mode")}</span>
            <Switch checked={dark} tabIndex={-1} aria-hidden className="pointer-events-none" />
          </DropdownItem>
          <DropdownSeparator />
          {!demo ? (
            <DropdownItem onSelect={() => setChanging(true)}>
              <KeyRound />
              {tr("Change password")}
            </DropdownItem>
          ) : null}
          <DropdownItem onSelect={() => void signOut()}>
            {demo ? <UserRound /> : <LogOut />}
            {demo ? tr("Switch person") : tr("Sign out")}
          </DropdownItem>
          {demo ? (
            <>
              <DropdownSeparator />
              <DropdownItem onSelect={resetDemo}>
                <RotateCcw />
                {tr("Reset demo data")}
              </DropdownItem>
            </>
          ) : null}
        </DropdownContent>
      </Dropdown>
      <ChangePasswordSheet open={changing} onOpenChange={setChanging} />
    </>
  );
}

function TabBar({ pathname }: { pathname: string }) {
  const open = useOpenFindings().data ?? 0;
  const tabs = useVisible(TABS);
  const recordPaths = RECORDS.map((r) => r.to);
  const morePaths = [...DOCUMENTS.map((d) => d.to), ...PLAN.map((p) => p.to), SETTINGS.to];
  return (
    <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden">
      <ul
        className="grid h-[var(--tabbar-h)]"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => {
          const active =
            isActive(pathname, tab.to) ||
            (tab.to === "/records" && recordPaths.some((p) => isActive(pathname, p))) ||
            (tab.to === "/more" && morePaths.some((p) => isActive(pathname, p)));
          const Icon = tab.icon;
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[11.5px]",
                  active ? "font-medium text-primary" : "text-muted",
                )}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2 : 1.6} />
                {tab.label}
                {tab.to === "/agent" && open > 0 ? (
                  <span className="num absolute left-1/2 top-2 ml-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10.5px] font-semibold text-on-accent">
                    {open}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ModuleOff({ label }: { label: string }) {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-display text-[30px]">{tr("{module} is switched off", { module: label })}</h1>
      <p className="mt-2 text-muted">
        {tr("An administrator can switch it on in Settings, under Organisation.")}
      </p>
      <Link to="/" className="mt-6 inline-block text-primary hover:underline">
        {tr("Go to Today")}
      </Link>
    </main>
  );
}
