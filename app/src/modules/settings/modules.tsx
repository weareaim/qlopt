// Components behind the setup steps in setup.ts, and the data the step statuses are computed from.
import * as React from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpenText,
  Building2,
  CalendarCheck2,
  CircleCheckBig,
  FlaskConical,
  Gauge,
  Link2,
  MessageSquareWarning,
  PackageCheck,
  PackageX,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Van,
  UsersRound,
  Wrench,
  Activity,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { useRows } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Button } from "@/components/ui/button";
import { tr, trn } from "@/lib/i18n";
import type { PanelId, SetupFacts, SetupKey, StepDef } from "./setup";
import { ListEditor } from "./lists";
import { AgentIntro, AgentRules } from "./agent";
import { ConnectionsTab } from "./connections";
import { ApiKeysSection } from "./api-keys";
import { SpecificationsTab } from "./specifications";
import { DocumentCategoriesTab } from "./document-categories";
import { MachineValidationRolesPanel, MachineValidationSetupTab } from "./machine-validation-setup";
import { PeopleTab } from "./people";
import { PositionsStep } from "./positions";
import { ImportStep } from "./suppliers-import";
import { DocumentsStep, FormsStep, HazardsStep, StartStep, TypesStep } from "./suppliers-setup";
import {
  OrganisationDetails,
  OrganisationLanguage,
  OrganisationStandards,
  SupplierReminders,
} from "./organisation";
import { RowList } from "./parts";

export const ICONS: Record<SetupKey, LucideIcon> = {
  organisation: Building2,
  people: UsersRound,
  agent: Sparkles,
  connections: Link2,
  actions: CircleCheckBig,
  complaints: MessageSquareWarning,
  holds: PackageX,
  lab: FlaskConical,
  haccp: ShieldCheck,
  receiving: PackageCheck,
  suppliers: Van,
  equipment: Gauge,
  machine_validation: ScanSearch,
  documents: BookOpenText,
  schedule: CalendarCheck2,
  maintenance: Wrench,
  reports: Activity,
};

/** Everything the step checks need, from one set of queries. Null while loading. */
export function useSetupFacts(): SetupFacts | null {
  const { organization } = useReadySession();
  const lists = useRows("list_items");
  const people = useRows("people");
  const limitSets = useRows("limit_sets");
  const controlPoints = useRows("control_points");
  const productGroups = useRows("product_groups");
  const supplierTypes = useRows("supplier_types");
  const documentTypes = useRows("supplier_document_types");
  const suppliers = useRows("suppliers");
  const chapters = useRows("document_categories");
  const positions = useRows("positions");
  const all = [
    lists,
    people,
    limitSets,
    controlPoints,
    productGroups,
    supplierTypes,
    documentTypes,
    suppliers,
    chapters,
    positions,
  ];
  if (all.some((q) => q.isLoading)) return null;
  const perList: Record<string, number> = {};
  for (const i of lists.data ?? []) if (i.active) perList[i.list_key] = (perList[i.list_key] ?? 0) + 1;
  return {
    org: {
      name: organization.name,
      legal_name: organization.legal_name ?? null,
      sites: organization.sites ?? [],
      standards: organization.standards ?? [],
    },
    lists: perList,
    activePeople: (people.data ?? []).filter((p) => p.active).length,
    limitSets: (limitSets.data ?? []).length,
    controlPoints: (controlPoints.data ?? []).filter((c) => c.active).length,
    productGroups: (productGroups.data ?? []).filter((g) => !g.archived_at).length,
    supplierTypes: (supplierTypes.data ?? []).filter((t) => t.active).length,
    documentTypes: (documentTypes.data ?? []).filter((t) => t.active).length,
    suppliers: (suppliers.data ?? []).length,
    chapters: (chapters.data ?? []).filter((c) => c.active).length,
    openPositions: (positions.data ?? []).filter((p) => p.status === "open").length,
  };
}

/** A count with a button to where the work is done. */
function Pointer({
  title,
  text,
  to,
  search,
  label,
}: {
  title: string;
  text: string;
  to: string;
  search?: Record<string, string>;
  label: string;
}) {
  return (
    <RowList className="max-w-[760px]">
      <li className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{title}</p>
          <p className="text-[13px] text-muted">{text}</p>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link to={to} search={search as never}>
            {label}
            <ArrowRight />
          </Link>
        </Button>
      </li>
    </RowList>
  );
}

function ControlPointsPanel() {
  const points = (useRows("control_points").data ?? []).filter((c) => c.active);
  const ccps = points.filter((c) => c.type === "CCP").length;
  return (
    <Pointer
      title={trn(points.length, "{n} control point", "{n} control points")}
      text={points.length ? tr("{n} of them are CCPs.", { n: ccps }) : tr("No control points yet.")}
      to="/haccp"
      label={tr("Open HACCP")}
    />
  );
}

function GoodsInBasisPanel() {
  const suppliers = useRows("suppliers").data ?? [];
  const approved = suppliers.filter((s) => s.status === "approved").length;
  return (
    <Pointer
      title={trn(suppliers.length, "{n} supplier", "{n} suppliers")}
      text={tr("{n} approved. Set up supplier management first, then goods in follows.", { n: approved })}
      to="/settings"
      search={{ module: "suppliers" }}
      label={tr("Set up suppliers")}
    />
  );
}

const PANELS: Record<PanelId, React.ComponentType<{ editable: boolean }>> = {
  "org-details": OrganisationDetails,
  "org-language": OrganisationLanguage,
  "org-standards": OrganisationStandards,
  people: () => <PeopleTab part="people" />,
  roles: () => <PeopleTab part="roles" />,
  "agent-intro": AgentIntro,
  "agent-all": () => <AgentRules />,
  "data-sources": ConnectionsTab,
  "api-keys": ApiKeysSection,
  "limit-sets": SpecificationsTab,
  "control-points": ControlPointsPanel,
  "hazard-analysis": HazardsStep,
  "goods-in-basis": GoodsInBasisPanel,
  "supplier-start": StartStep,
  "supplier-types": TypesStep,
  "supplier-documents": DocumentsStep,
  "supplier-forms": FormsStep,
  "supplier-import": ImportStep,
  "supplier-positions": PositionsStep,
  "supplier-reminders": SupplierReminders,
  "mv-questions": () => <MachineValidationSetupTab part="questions" />,
  "mv-checks": () => <MachineValidationSetupTab part="checks" />,
  "mv-roles": MachineValidationRolesPanel,
  "doc-chapters": DocumentCategoriesTab,
};

/** The settings screen of one step. */
export function StepBody({ step }: { step: StepDef }) {
  const { can } = useReadySession();
  const editable = can(step.permission);
  const k = step.kind;
  if (k.type === "list") return <ListEditor listKey={k.listKey} />;
  if (k.type === "rules") return <AgentRules ruleKeys={k.ruleKeys} />;
  const Panel = PANELS[k.panel];
  return <Panel editable={editable} />;
}
