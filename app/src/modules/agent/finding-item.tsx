import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Bot, Check, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { Finding } from "@/domain/types";
import { SEVERITY } from "@/domain/status";
import { StatusDot } from "@/components/ui/status";
import { Button } from "@/components/ui/button";
import { SourceLink, sourceRoute } from "@/components/app/detail";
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

/** Evidence lines shown straight away; more than this folds open on request. */
const EVIDENCE_SHOWN = 3;

/** One agent finding: what it saw, the evidence, what it prepared or did, and the decision for a person. */
export function FindingItem({ finding, compact = false }: { finding: Finding; compact?: boolean }) {
  const { repo, actor, can, me } = useReadySession();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const sev = SEVERITY[finding.severity];
  const canAct = can("records.edit");
  const isOpen = finding.status === "open";
  const route = sourceRoute(finding.source_type);
  const evidence = finding.evidence ?? [];
  // Folding away a single line saves nothing, so up to one extra line is simply shown.
  const shown =
    open || compact || evidence.length <= EVIDENCE_SHOWN + 1 ? evidence : evidence.slice(0, EVIDENCE_SHOWN);
  const hidden = evidence.length - shown.length;

  const handle = async (fn: () => Promise<string>, undoable = false) => {
    setBusy(true);
    try {
      const msg = await fn();
      toast.success(msg, {
        description: undoable ? finding.title : undefined,
        action: undoable
          ? {
              label: tr("Undo"),
              onClick: () =>
                void repo
                  .update(
                    "findings",
                    finding.id,
                    { status: "open", handled_by: null, handled_at: null },
                    actor,
                  )
                  .then(() => qc.invalidateQueries()),
            }
          : undefined,
      });
      await qc.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () =>
    handle(async () => {
      await repo.update(
        "findings",
        finding.id,
        { status: "dismissed", handled_by: me.full_name, handled_at: new Date().toISOString() },
        actor,
      );
      return tr("Finding dismissed");
    }, true);

  return (
    <li className="px-4 py-4 md:px-5">
      <div className="flex gap-3">
        <StatusDot tone={sev.tone} className="mt-[7px]" />
        <span className="sr-only">{sev.label}:</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-[15px] font-medium leading-snug">{finding.title}</h3>
            <span className="flex shrink-0 items-center gap-1 text-[13px] text-faint">
              {ago(finding.created_at)}
              {isOpen && canAct ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={dismiss}
                  aria-label={tr("Dismiss")}
                  title={tr("Dismiss")}
                  className="-my-2 -mr-2 flex size-9 items-center justify-center rounded-full text-muted hover:bg-primary-tint/60 hover:text-foreground sm:hidden"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </span>
          </div>
          <p className={cn("mt-1 text-[14px] text-muted", compact && "line-clamp-2")}>{finding.detail}</p>

          {/* The evidence is what a person decides on, so it is visible without a click. */}
          {shown.length && !compact ? (
            <dl className="mt-3 grid grid-cols-[minmax(0,auto)_1fr] gap-x-4 gap-y-1.5 rounded-[10px] bg-background px-3.5 py-3 text-[13.5px]">
              {shown.map((e, i) => (
                <React.Fragment key={i}>
                  <dt className="text-muted">{e.label}</dt>
                  <dd className="num font-medium">{e.value}</dd>
                </React.Fragment>
              ))}
              {hidden > 0 || (open && evidence.length > EVIDENCE_SHOWN) ? (
                <dd className="col-span-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen((o) => !o)}
                    className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary hover:underline"
                    aria-expanded={open}
                  >
                    {open ? tr("Show less") : tr("Show {n} more", { n: hidden })}
                    <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
                  </button>
                </dd>
              ) : null}
            </dl>
          ) : null}

          {/* What the agent already did: plain text with its own mark, not link-coloured, since it is not a link. */}
          {finding.outcome ? (
            <p className="mt-2.5 flex items-start gap-2 text-[13.5px] text-foreground/85">
              <span className="mt-px inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-tint/70 px-2 py-0.5 text-[12px] font-medium text-primary">
                <Bot className="size-3.5" />
                {tr("Agent")}
              </span>
              <span>{finding.outcome}</span>
            </p>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
            {!route || !isOpen || !canAct || finding.proposal ? (
              <span>
                {tr("Source:")}{" "}
                <SourceLink type={finding.source_type} id={finding.source_id} label={finding.source_label} />
              </span>
            ) : null}
            {!isOpen && finding.handled_by ? (
              <span>{tr("Handled by {name}", { name: tr(finding.handled_by) })}</span>
            ) : null}
          </div>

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
              ) : route && finding.source_id ? (
                // Without a prepared step, the next move is in the record itself (the supplier's dossier, the lab
                // result): one click there instead of hunting for the small source link.
                <Button size="sm" asChild>
                  <Link to={route} params={{ id: finding.source_id } as never}>
                    {tr("Open {name}", { name: finding.source_label ?? tr("record") })}
                    <ArrowRight />
                  </Link>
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
                  }, true)
                }
              >
                {tr("Mark as handled")}
              </Button>
              <Button
                size="sm"
                variant="quiet"
                disabled={busy}
                onClick={dismiss}
                className="hidden sm:inline-flex"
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
