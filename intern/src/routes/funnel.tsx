import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Page, PageHeader, Loading, EmptyState } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { moveDeal } from "@/data/api";
import {
  STAGES,
  formatDate,
  formatEuro,
  positionBetween,
  stageTotals,
  type Deal,
  type Stage,
} from "@/domain/crm";
import { DealSheet, ReasonSheet } from "@/modules/crm/deal-sheet";
import { errorMessage, useDeals, useRefresh } from "@/modules/crm/hooks";
import { useWorkflowSuggestion } from "@/modules/planning/workflow-sheets";

export const Route = createFileRoute("/funnel")({ component: Funnel });

type Pending = { deal: Deal; stage: Stage; position: number };

function Funnel() {
  const deals = useDeals();
  const qc = useQueryClient();
  const refresh = useRefresh();
  const workflows = useWorkflowSuggestion();
  const [editing, setEditing] = React.useState<Deal | null>(null);
  const [creating, setCreating] = React.useState<Stage | null>(null);
  const [reasonFor, setReasonFor] = React.useState<Pending | null>(null);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [over, setOver] = React.useState<{ stage: Stage; before: string | null } | null>(null);

  const all = deals.data ?? [];
  const totals = stageTotals(all);
  const openValue = totals.filter((t) => t.stage === "kans" || t.stage === "offerte");

  async function commit({ deal, stage, position }: Pending, reason: string | null) {
    // Direct op het bord tonen, daarna opslaan.
    qc.setQueryData<Deal[]>(["deals"], (old) =>
      (old ?? []).map((d) =>
        d.id === deal.id ? { ...d, stage, position, lost_reason: stage === "afgewezen" ? reason : null } : d,
      ),
    );
    try {
      await moveDeal({ data: { id: deal.id, stage, position, lost_reason: reason } });
      if (stage !== deal.stage)
        void workflows.suggest({ dealId: deal.id, companyId: deal.company_id, companyName: deal.company_name, stage });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      await refresh();
    }
  }

  function drop(stage: Stage, beforeId: string | null) {
    const deal = all.find((d) => d.id === dragId);
    setDragId(null);
    setOver(null);
    if (!deal) return;
    const column = all.filter((d) => d.stage === stage && d.id !== deal.id).sort((a, b) => a.position - b.position);
    const idx = beforeId ? column.findIndex((d) => d.id === beforeId) : column.length;
    const at = idx < 0 ? column.length : idx;
    const position = positionBetween(column[at - 1]?.position ?? null, column[at]?.position ?? null);
    const pending = { deal, stage, position };
    if (stage === "afgewezen" && deal.stage !== "afgewezen") setReasonFor(pending);
    else void commit(pending, deal.stage === "afgewezen" && stage === "afgewezen" ? deal.lost_reason : null);
  }

  return (
    <Page className="max-w-[1400px]">
      <PageHeader
        title="Funnel"
        description={
          deals.data
            ? `Open: ${plural(openValue.reduce((n, t) => n + t.count, 0))}, ${formatEuro(
                openValue.reduce((n, t) => n + t.once, 0),
              )} eenmalig. Sleep een kaart naar een andere kolom om de status te wijzigen.`
            : undefined
        }
        actions={
          <Button onClick={() => setCreating("kans")}>
            <Plus /> Nieuwe kans
          </Button>
        }
      />
      {deals.isPending ? (
        <Loading />
      ) : all.length === 0 ? (
        <EmptyState
          title="Nog geen kansen"
          text="Voeg de eerste kans toe. Een nieuwe klant maak je daarbij meteen aan."
          action={
            <Button onClick={() => setCreating("kans")}>
              <Plus /> Nieuwe kans
            </Button>
          }
        />
      ) : (
        <div className="scroll-fade-x -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
          {STAGES.map((s) => {
            const t = totals.find((x) => x.stage === s.key)!;
            const column = all.filter((d) => d.stage === s.key).sort((a, b) => a.position - b.position);
            const isOver = over?.stage === s.key;
            return (
              <section
                key={s.key}
                aria-label={s.label}
                className={cn(
                  "flex w-[82vw] max-w-[340px] shrink-0 snap-start flex-col rounded-[var(--radius-panel)] border bg-surface/60 md:w-auto md:max-w-none",
                  isOver ? "border-primary/50 bg-primary-tint/40" : "border-line",
                )}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  if (!isOver || over?.before !== null) setOver({ stage: s.key, before: null });
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(s.key, over?.stage === s.key ? over.before : null);
                }}
              >
                <header className="flex items-start justify-between gap-2 px-4 pb-2 pt-3.5">
                  <div>
                    <h2 className="flex items-center gap-2 font-heading text-[15px]">
                      <StatusDot tone={s.tone} />
                      {s.label}
                      <span className="num text-[13px] font-medium text-muted">{t.count}</span>
                    </h2>
                    <p className="num mt-0.5 text-[12.5px] text-muted">
                      {t.count ? formatEuro(t.once) : s.hint}
                      {t.monthly ? ` + ${formatEuro(t.monthly)} p/m` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreating(s.key)}
                    className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-primary-tint hover:text-primary"
                    title={`Nieuwe kans in ${s.label}`}
                  >
                    <Plus className="size-4" />
                    <span className="sr-only">Nieuwe kans in {s.label}</span>
                  </button>
                </header>
                <ol className="flex min-h-24 flex-1 flex-col gap-2 px-2.5 pb-3">
                  {column.map((d) => (
                    <li
                      key={d.id}
                      onDragOver={(e) => {
                        if (!dragId || dragId === d.id) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (over?.before !== d.id) setOver({ stage: s.key, before: d.id });
                      }}
                    >
                      {isOver && over?.before === d.id ? <DropLine /> : null}
                      <DealCard
                        deal={d}
                        dragging={dragId === d.id}
                        onOpen={() => setEditing(d)}
                        onDragStart={() => setDragId(d.id)}
                        onDragEnd={() => {
                          setDragId(null);
                          setOver(null);
                        }}
                      />
                    </li>
                  ))}
                  {isOver && over?.before === null && dragId ? <DropLine /> : null}
                </ol>
              </section>
            );
          })}
        </div>
      )}

      <DealSheet open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} deal={editing} />
      <DealSheet
        open={creating != null}
        onOpenChange={(o) => !o && setCreating(null)}
        initialStage={creating ?? "kans"}
      />
      {workflows.sheet}
      <ReasonSheet
        open={Boolean(reasonFor)}
        onOpenChange={(o) => !o && setReasonFor(null)}
        title={reasonFor ? `${reasonFor.deal.company_name}: ${reasonFor.deal.title}` : ""}
        onConfirm={(reason) => {
          const p = reasonFor!;
          setReasonFor(null);
          void commit(p, reason);
        }}
      />
    </Page>
  );
}

const plural = (n: number) => (n === 1 ? "1 kans" : `${n} kansen`);

function DropLine() {
  return <div aria-hidden className="mx-1 mb-2 h-0.5 rounded-full bg-primary" />;
}

function DealCard({
  deal,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  deal: Deal;
  dragging: boolean;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", deal.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "group cursor-grab rounded-[12px] border border-line bg-surface p-3 shadow-[0_1px_2px_rgba(20,41,43,0.04)] transition-opacity active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          to="/klanten/$id"
          params={{ id: deal.company_id }}
          className="min-w-0 truncate text-[14.5px] font-semibold hover:text-primary hover:underline"
          draggable={false}
        >
          {deal.company_name}
        </Link>
        {deal.owner_initials ? (
          <span className="shrink-0 rounded-full bg-primary-tint px-1.5 py-0.5 text-[11.5px] font-semibold text-primary">
            {deal.owner_initials}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="mt-0.5 block w-full text-left text-[13.5px] text-muted hover:text-foreground"
      >
        {deal.title}
        <span className="num mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px]">
          {deal.amount_once != null ? <span className="font-semibold text-foreground">{formatEuro(deal.amount_once)}</span> : null}
          {deal.amount_monthly ? <span>{formatEuro(deal.amount_monthly)} p/m</span> : null}
          {deal.expected_date ? <span>{formatDate(deal.expected_date)}</span> : null}
        </span>
        {deal.stage === "afgewezen" && deal.lost_reason ? (
          <span className="mt-1.5 block text-[12.5px] italic">{deal.lost_reason}</span>
        ) : null}
        <span className="sr-only">Bewerken</span>
      </button>
    </article>
  );
}
