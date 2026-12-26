import * as React from "react";
import { Link } from "@tanstack/react-router";
import { Bot, UserRound } from "lucide-react";
import type { AuditEntry, TableName } from "@/domain/types";
import { useAudit } from "@/app/data";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/** Two-column facts on desktop, stacked on phones. */
export function Facts({
  items,
  className,
}: {
  items: { label: string; value: React.ReactNode; wide?: boolean }[];
  className?: string;
}) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2", className)}>
      {items.map((it) => (
        <div key={it.label} className={cn("min-w-0", it.wide && "sm:col-span-2")}>
          <dt className="text-[13px] font-medium text-muted">{it.label}</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words text-[15px]">{it.value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Two-pane detail layout: main content and a side column (status, workflow, history). */
export function DetailLayout({ main, side }: { main: React.ReactNode; side: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
      <div className="min-w-0">{main}</div>
      <aside className="flex flex-col gap-6">{side}</aside>
    </div>
  );
}

export function SideBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5">
      <h3 className="font-heading mb-3 text-[14.5px] text-foreground">{title}</h3>
      {children}
    </div>
  );
}

const SOURCE_ROUTES: Partial<Record<string, string>> = {
  complaints: "/complaints/$id",
  complaint: "/complaints/$id",
  holds: "/holds/$id",
  lab_results: "/lab/$id",
  lab: "/lab/$id",
  control_points: "/haccp/$id",
  deliveries: "/goods-in/$id",
  suppliers: "/suppliers/$id",
  equipment: "/equipment/$id",
  system_maintenance: "/maintenance/$id",
  qa_meetings: "/qa-meetings/$id",
  machine_validations: "/machine-validation/$id",
  documents: "/documents/$id",
  actions: "/actions/$id",
};

/** The page of a source record, or null when it has none. */
export const sourceRoute = (type: string | null) => (type ? (SOURCE_ROUTES[type] ?? null) : null);

/** Link to the record that something came from (a complaint, a lab result, an agent finding...). */
export function SourceLink({
  type,
  id,
  label,
}: {
  type: string | null;
  id: string | null;
  label: string | null;
}) {
  if (!label) return <span className="text-muted">-</span>;
  const route = type ? SOURCE_ROUTES[type] : undefined;
  if (!route || !id) return <span>{label}</span>;
  return (
    <Link to={route} params={{ id } as never} className="text-primary underline-offset-4 hover:underline">
      {label}
    </Link>
  );
}

// English labels; translated where shown.
const FIELD_LABELS: Record<string, string> = {
  status: "Status",
  owner_id: "Owner",
  due_date: "Due date",
  root_cause: "Root cause",
  action_taken: "Action taken",
  preventive_action: "Preventive action",
  handler_id: "Handler",
  decision_note: "Decision",
  status_note: "Reason",
  last_calibration_passed: "Calibration result",
  last_certificate_ref: "Certificate",
};

function describe(entry: AuditEntry): string {
  if (entry.action === "insert") return tr("Created");
  if (entry.action === "delete") return tr("Deleted");
  const keys = Object.keys(entry.changes ?? {});
  const status = (entry.changes as Record<string, { to: unknown }> | null)?.status;
  const note = (entry.changes as Record<string, { to: unknown }> | null)?.status_note?.to;
  if (status)
    return (
      tr("Status changed to {status}", { status: tr(humanize(String(status.to))).toLowerCase() }) +
      (note ? `: ${String(note)}` : "")
    );
  return tr("Updated {fields}", {
    fields: keys.map((k) => tr(FIELD_LABELS[k] ?? humanize(k)).toLowerCase()).join(", "),
  });
}

/** "in_review" becomes "In review", which is also its dictionary key. */
function humanize(value: string) {
  const s = value.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Who did what and when. Agent actions are marked so auditors can tell them apart. */
export function AuditTrail({ table, id }: { table: TableName; id: string }) {
  const { data } = useAudit(table, id);
  if (!data?.length) return <p className="text-[14px] text-muted">{tr("No changes recorded yet.")}</p>;
  return (
    <ol className="flex flex-col gap-3.5">
      {data.map((e) => (
        <li key={e.id} className="flex gap-3">
          <span
            className={cn(
              "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
              e.actor_kind === "agent"
                ? "bg-primary-tint text-primary"
                : "bg-background text-muted ring-1 ring-line",
            )}
          >
            {e.actor_kind === "agent" ? <Bot className="size-3.5" /> : <UserRound className="size-3.5" />}
          </span>
          <div className="min-w-0 text-[14px]">
            <div>{describe(e)}</div>
            <div className="text-[13px] text-muted">
              {tr(e.actor_name)}, {formatDateTime(e.at)}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
