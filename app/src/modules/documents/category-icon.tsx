import {
  BadgeCheck,
  BookOpen,
  Building2,
  ClipboardCheck,
  Factory,
  FileText,
  Folder,
  Leaf,
  Package,
  Paperclip,
  SearchCheck,
  ShieldCheck,
  Target,
  TriangleAlert,
  Truck,
  Users,
  Workflow,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Icons a category can have. Stored by name, so the database holds no code. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "book-open": BookOpen,
  building: Building2,
  package: Package,
  workflow: Workflow,
  "shield-check": ShieldCheck,
  "triangle-alert": TriangleAlert,
  target: Target,
  factory: Factory,
  wrench: Wrench,
  "clipboard-check": ClipboardCheck,
  "badge-check": BadgeCheck,
  "search-check": SearchCheck,
  paperclip: Paperclip,
  folder: Folder,
  "file-text": FileText,
  truck: Truck,
  users: Users,
  leaf: Leaf,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = CATEGORY_ICONS[name] ?? Folder;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-background text-foreground/80",
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}
