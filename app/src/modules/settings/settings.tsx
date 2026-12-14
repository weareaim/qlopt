import * as React from "react";
import { useRouterState } from "@tanstack/react-router";
import { Page, PageHeader } from "@/components/app/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrganisationTab } from "./organisation";
import { PeopleTab } from "./people";
import { ListsTab } from "./lists";
import { SpecificationsTab } from "./specifications";
import { AgentTab } from "./agent";
import { ConnectionsTab } from "./connections";
import { DocumentCategoriesTab } from "./document-categories";
import { SuppliersSetupTab } from "./suppliers-setup";
import { MachineValidationSetupTab } from "./machine-validation-setup";
import { tr } from "@/lib/i18n";

const TABS = [
  {
    value: "organisation",
    get label() {
      return tr("Organisation");
    },
    Component: OrganisationTab,
  },
  {
    value: "people",
    get label() {
      return tr("People and roles");
    },
    Component: PeopleTab,
  },
  {
    value: "lists",
    get label() {
      return tr("Lists");
    },
    Component: ListsTab,
  },
  {
    value: "documents",
    get label() {
      return tr("Documents");
    },
    Component: DocumentCategoriesTab,
  },
  {
    value: "suppliers",
    get label() {
      return tr("Suppliers");
    },
    Component: SuppliersSetupTab,
  },
  {
    value: "machine-validation",
    get label() {
      return tr("Machine validation");
    },
    Component: MachineValidationSetupTab,
  },
  {
    value: "specifications",
    get label() {
      return tr("Specifications");
    },
    Component: SpecificationsTab,
  },
  {
    value: "agent",
    get label() {
      return tr("Quality agent");
    },
    Component: AgentTab,
  },
  {
    value: "connections",
    get label() {
      return tr("Connections");
    },
    Component: ConnectionsTab,
  },
] as const;

type TabValue = (typeof TABS)[number]["value"];
const isTab = (v: unknown): v is TabValue => TABS.some((t) => t.value === v);

export function SettingsPage() {
  // The route has no search schema, so the tab is read from the raw search and written back with replaceState.
  const search = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  const fromUrl = isTab(search?.tab) ? search.tab : "organisation";
  const [tab, setTab] = React.useState<TabValue>(fromUrl);
  React.useEffect(() => setTab(fromUrl), [fromUrl]);
  const listRef = React.useRef<HTMLDivElement>(null);
  // On phones the tab list scrolls sideways: keep the active tab in view.
  React.useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (list && active)
      list.scrollLeft = Math.max(0, active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2);
  }, [tab]);

  const change = (v: string) => {
    if (!isTab(v)) return;
    setTab(v);
    try {
      const url = new URL(window.location.href);
      if (v === "organisation") url.searchParams.delete("tab");
      else url.searchParams.set("tab", v);
      window.history.replaceState(window.history.state, "", url);
    } catch {
      /* ignore */
    }
  };

  return (
    <Page>
      <PageHeader title={tr("Settings")} description={tr("How Qlopt is set up for your organisation.")} />
      <Tabs value={tab} onValueChange={change}>
        <TabsList ref={listRef} className="-mx-4 px-4 md:mx-0 md:px-0">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="min-h-10">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(({ value, Component }) => (
          <TabsContent key={value} value={value} className="pt-6 focus-visible:outline-none">
            <Component />
          </TabsContent>
        ))}
      </Tabs>
    </Page>
  );
}
