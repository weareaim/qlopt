import * as React from "react";
import { Bot, Check, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { Finding } from "@/domain/types";
import { SEVERITY } from "@/domain/status";
import { StatusDot } from "@/components/ui/status";
import { Button } from "@/components/ui/button";
import { SourceLink } from "@/components/app/detail";
import { useReadySession } from "@/app/session";
import { acceptProposal } from "@/agent/run";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

// English; translated where shown.
const PROPOSAL_VERB: Record<string, string> = {
  hold: "Place on hold",
  action: "Open action",
  message: "Approve message",
  task: "Schedule task",
};

/** One agent finding: what it saw, the evidence, what it prepared or did, and the decision for a person. */
export function FindingItem({ finding, compact = false }: { finding: Finding; compact?: boolean }) {
  const { repo, actor, can, me } = useReadySession();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const sev = SEVERITY[finding.severity];
  const canAct = can("records.edit");
  const isOpen = finding.status === "open";

  const handle = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      const msg = await fn();
      toast.success(msg);
      await qc.invalidateQueries();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-4 py-4 md:px-5">
      <div className="flex gap-3">
        <StatusDot tone={sev.tone} className="mt-[7px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-[15px] font-medium leading-snug">{finding.title}</h3>
            <span className="text-[13px] text-faint">{ago(finding.created_at)}</span>
          </div>
          <p className={cn("mt-1 text-[14px] text-muted", compact && "line-clamp-2")}>{finding.detail}</p>

          {finding.outcome ? (
            <p className="mt-2 flex items-start gap-1.5 text-[13.5px] text-primary">
              <Bot className="mt-0.5 size-3.5 shrink-0" />
              {finding.outcome}
            </p>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
            <span>
              {tr("Source:")}{" "}
              <SourceLink type={finding.source_type} id={finding.source_id} label={finding.source_label} />
            </span>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-0.5 hover:text-foreground"
              aria-expanded={open}
            >
              {tr("Evidence")}
              <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
            </button>
            {!isOpen && finding.handled_by ? (
              <span>{tr("Handled by {name}", { name: tr(finding.handled_by) })}</span>
            ) : null}
          </div>

          {open ? (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-[10px] bg-background px-3.5 py-3 text-[13.5px]">
              {finding.evidence.map((e, i) => (
                <React.Fragment key={i}>
                  <dt className="text-muted">{e.label}</dt>
                  <dd className="num">{e.value}</dd>
                </React.Fragment>
              ))}
            </dl>
          ) : null}

          {isOpen && canAct ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {finding.proposal ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => handle(() => acceptProposal(repo, finding, actor))}
                >
                  <Check />
                  {tr(PROPOSAL_VERB[finding.proposal.kind] ?? "Accept")}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  handle(async () => {
                    await repo.update(
                      "findings",
                      finding.id,
                      { status: "resolved", handled_by: me.full_name, handled_at: new Date().toISOString() },
                      actor,
                    );
                    return tr("Marked as handled");
                  })
                }
              >
                {tr("Mark as handled")}
              </Button>
              <Button
                size="sm"
                variant="quiet"
                disabled={busy}
                onClick={() =>
                  handle(async () => {
                    await repo.update(
                      "findings",
                      finding.id,
                      { status: "dismissed", handled_by: me.full_name, handled_at: new Date().toISOString() },
                      actor,
                    );
                    return tr("Finding dismissed");
                  })
                }
              >
                <X />
                {tr("Dismiss")}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function FindingList({ findings, compact }: { findings: Finding[]; compact?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {findings.map((f) => (
        <FindingItem key={f.id} finding={f} compact={compact} />
      ))}
    </ul>
  );
}

export function sortFindings(rows: Finding[]) {
  const order = { critical: 0, warning: 1, info: 2 } as const;
  return [...rows].sort(
    (a, b) => order[a.severity] - order[b.severity] || (a.created_at < b.created_at ? 1 : -1),
  );
}
