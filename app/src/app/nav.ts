import {
  Activity,
  BookOpenText,
  CalendarCheck2,
  CircleCheckBig,
  ClipboardCheck,
  ClipboardList,
  FlaskConical,
  Gauge,
  Home,
  LayoutGrid,
  MessageSquareWarning,
  PackageCheck,
  PackageX,
  ScanSearch,
  Settings,
  ShieldCheck,
  Truck,
  Wrench,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ModuleKey } from "@/domain/types";
import { tr } from "@/lib/i18n";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleKey;
  description?: string;
}

export const PRIMARY: NavItem[] = [
  {
    to: "/",
    get label() {
      return tr("Today");
    },
    icon: Home,
  },
  {
    to: "/agent",
    get label() {
      return tr("Agent");
    },
    icon: ScanSearch,
    module: "agent",
    get description() {
      return tr("What the quality agent found and did");
    },
  },
  {
    to: "/actions",
    get label() {
      return tr("Actions");
    },
    icon: CircleCheckBig,
    module: "actions",
    get description() {
      return tr("Corrective and preventive actions");
    },
  },
];

export const RECORDS: NavItem[] = [
  {
    to: "/complaints",
    get label() {
      return tr("Complaints");
    },
    icon: MessageSquareWarning,
    module: "complaints",
    get description() {
      return tr("Customer, consumer and supplier complaints");
    },
  },
  {
    to: "/holds",
    get label() {
      return tr("Holds");
    },
    icon: PackageX,
    module: "holds",
    get description() {
      return tr("Product on hold and release decisions");
    },
  },
  {
    to: "/lab",
    get label() {
      return tr("Lab results");
    },
    icon: FlaskConical,
    module: "lab",
    get description() {
      return tr("Samples, results and specifications");
    },
  },
  {
    to: "/haccp",
    label: "HACCP",
    icon: ShieldCheck,
    module: "haccp",
    get description() {
      return tr("Control points and monitoring");
    },
  },
  {
    to: "/goods-in",
    get label() {
      return tr("Goods in");
    },
    icon: PackageCheck,
    module: "receiving",
    get description() {
      return tr("Deliveries and incoming checks");
    },
  },
  {
    to: "/suppliers",
    get label() {
      return tr("Suppliers");
    },
    icon: Truck,
    module: "suppliers",
    get description() {
      return tr("Approval, certificates and reviews");
    },
  },
  {
    to: "/equipment",
    get label() {
      return tr("Equipment");
    },
    icon: Gauge,
    module: "equipment",
    get description() {
      return tr("Measuring equipment and calibration");
    },
  },
  {
    to: "/machine-validation",
    get label() {
      return tr("Machine validation");
    },
    icon: ClipboardCheck,
    module: "machine_validation",
    get description() {
      return tr("Release of new and changed machines");
    },
  },
  {
    to: "/maintenance",
    get label() {
      return tr("System maintenance");
    },
    icon: Wrench,
    get description() {
      return tr("Maintenance of the quality system");
    },
  },
  {
    to: "/qa-meetings",
    get label() {
      return tr("QA/MT meeting");
    },
    icon: UsersRound,
    get description() {
      return tr("Minutes of the QA/MT meetings");
    },
  },
];

export const DOCUMENTS: NavItem[] = [
  {
    to: "/documents",
    get label() {
      return tr("Quality manual");
    },
    icon: BookOpenText,
    module: "documents",
    get description() {
      return tr("Quality manual, procedures and approvals");
    },
  },
];

export const PLAN: NavItem[] = [
  {
    to: "/schedule",
    get label() {
      return tr("Schedule");
    },
    icon: CalendarCheck2,
    module: "schedule",
    get description() {
      return tr("Planned quality activities");
    },
  },
  {
    to: "/reports",
    get label() {
      return tr("Reports");
    },
    icon: Activity,
    module: "reports",
    get description() {
      return tr("Monthly quality report and KPIs");
    },
  },
];

export const SETTINGS: NavItem = {
  to: "/settings",
  get label() {
    return tr("Settings");
  },
  icon: Settings,
};

/** Mobile tab bar: four destinations plus "More". */
export const TABS: NavItem[] = [
  PRIMARY[0],
  PRIMARY[1],
  PRIMARY[2],
  {
    to: "/records",
    get label() {
      return tr("Records");
    },
    icon: ClipboardList,
  },
  {
    to: "/more",
    get label() {
      return tr("More");
    },
    icon: LayoutGrid,
  },
];
