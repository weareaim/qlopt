import {
  Activity,
  BookOpenText,
  CalendarCheck2,
  CircleCheckBig,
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
  type LucideIcon,
} from "lucide-react";
import type { ModuleKey } from "@/domain/types";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleKey;
  description?: string;
}

export const PRIMARY: NavItem[] = [
  { to: "/", label: "Today", icon: Home },
  {
    to: "/agent",
    label: "Agent",
    icon: ScanSearch,
    module: "agent",
    description: "What the quality agent found and did",
  },
  {
    to: "/actions",
    label: "Actions",
    icon: CircleCheckBig,
    module: "actions",
    description: "Corrective and preventive actions",
  },
];

export const RECORDS: NavItem[] = [
  {
    to: "/complaints",
    label: "Complaints",
    icon: MessageSquareWarning,
    module: "complaints",
    description: "Customer, consumer and supplier complaints",
  },
  {
    to: "/holds",
    label: "Holds",
    icon: PackageX,
    module: "holds",
    description: "Product on hold and release decisions",
  },
  {
    to: "/lab",
    label: "Lab results",
    icon: FlaskConical,
    module: "lab",
    description: "Samples, results and specifications",
  },
  {
    to: "/haccp",
    label: "HACCP",
    icon: ShieldCheck,
    module: "haccp",
    description: "Control points and monitoring",
  },
  {
    to: "/goods-in",
    label: "Goods in",
    icon: PackageCheck,
    module: "receiving",
    description: "Deliveries and incoming checks",
  },
  {
    to: "/suppliers",
    label: "Suppliers",
    icon: Truck,
    module: "suppliers",
    description: "Approval, certificates and reviews",
  },
  {
    to: "/equipment",
    label: "Equipment",
    icon: Gauge,
    module: "equipment",
    description: "Measuring equipment and calibration",
  },
];

export const PLAN: NavItem[] = [
  {
    to: "/schedule",
    label: "Schedule",
    icon: CalendarCheck2,
    module: "schedule",
    description: "Planned quality activities",
  },
  {
    to: "/documents",
    label: "Documents",
    icon: BookOpenText,
    module: "documents",
    description: "Quality manual, procedures and approvals",
  },
  {
    to: "/reports",
    label: "Reports",
    icon: Activity,
    module: "reports",
    description: "Monthly quality report and KPIs",
  },
];

export const SETTINGS: NavItem = { to: "/settings", label: "Settings", icon: Settings };

/** Mobile tab bar: four destinations plus "More". */
export const TABS: NavItem[] = [
  PRIMARY[0],
  PRIMARY[1],
  PRIMARY[2],
  { to: "/records", label: "Records", icon: ClipboardList },
  { to: "/more", label: "More", icon: LayoutGrid },
];
