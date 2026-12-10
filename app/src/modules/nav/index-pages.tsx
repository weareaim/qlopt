import { Link } from "@tanstack/react-router";
import * as React from "react";
import { ChevronRight, KeyRound, LogOut, RotateCcw, UserRound } from "lucide-react";
import { DOCUMENTS, PLAN, RECORDS, SETTINGS, type NavItem } from "@/app/nav";
import { useReadySession } from "@/app/session";
import { Page, PageHeader, Section } from "@/components/app/page";
import { initials } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/app/language-switch";
import { Switch } from "@/components/ui/switch";
import { useTheme } from "@/lib/theme";
import { ChangePasswordSheet } from "@/components/app/change-password";

function NavRows({ items }: { items: NavItem[] }) {
  const { organization } = useReadySession();
  const visible = items.filter((i) => !i.module || organization.modules[i.module] !== false);
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {visible.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.to}>
            <Link to={item.to} className="flex items-center gap-4 px-4 py-3.5 hover:bg-background">
              <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.6} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{item.label}</span>
                {item.description ? (
                  <span className="block truncate text-[13.5px] text-muted">{item.description}</span>
                ) : null}
              </span>
              <ChevronRight className="size-4 text-faint" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Mobile entry point for all record types. */
export function RecordsIndexPage() {
  const { organization } = useReadySession();
  const documentsVisible = organization.modules.documents !== false;
  return (
    <Page>
      <PageHeader title={tr("Records")} />
      {documentsVisible ? (
        <Section title={tr("Documents")}>
          <NavRows items={DOCUMENTS} />
        </Section>
      ) : null}
      <Section title={tr("Records")}>
        <NavRows items={RECORDS} />
      </Section>
    </Page>
  );
}

export function MoreIndexPage() {
  const { me, role, demo, signOut, resetDemo, organization } = useReadySession();
  const [changing, setChanging] = React.useState(false);
  const [theme, setTheme] = useTheme();
  return (
    <Page>
      <PageHeader title={tr("More")} />
      {organization.modules.documents !== false ? (
        <Section title={tr("Documents")}>
          <NavRows items={DOCUMENTS} />
        </Section>
      ) : null}
      <Section title={tr("Records")}>
        <NavRows items={RECORDS} />
      </Section>
      <Section title={tr("Planning")}>
        <NavRows items={PLAN} />
      </Section>
      <Section>
        <NavRows items={[SETTINGS]} />
      </Section>
      <Section title={tr("Account")}>
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
          <div className="flex items-center gap-3 px-4 py-4">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary-tint text-[13px] font-semibold text-primary">
              {initials(me.full_name)}
            </span>
            <div>
              <div className="text-[15px] font-medium">{me.full_name}</div>
              <div className="text-[13.5px] text-muted">
                {role ? tr(role.name) : null}, {organization.name}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
            <span className="text-[15px]">{tr("Language")}</span>
            <LanguageSwitch />
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-line px-4 py-3">
            <span className="text-[15px]">{tr("Dark mode")}</span>
            <Switch checked={theme === "dark"} onCheckedChange={(on) => setTheme(on ? "dark" : "light")} />
          </label>
          {!demo ? (
            <button
              type="button"
              onClick={() => setChanging(true)}
              className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left text-[15px] hover:bg-background"
            >
              <KeyRound className="size-5 text-muted" />
              {tr("Change password")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left text-[15px] hover:bg-background"
          >
            {demo ? <UserRound className="size-5 text-muted" /> : <LogOut className="size-5 text-muted" />}
            {demo ? tr("Switch person") : tr("Sign out")}
          </button>
          {demo ? (
            <button
              type="button"
              onClick={resetDemo}
              className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left text-[15px] hover:bg-background"
            >
              <RotateCcw className="size-5 text-muted" />
              {tr("Reset demo data")}
            </button>
          ) : null}
        </div>
      </Section>
      <ChangePasswordSheet open={changing} onOpenChange={setChanging} />
    </Page>
  );
}
