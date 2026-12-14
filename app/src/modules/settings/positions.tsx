// Setup wizard, step Positions: decisions QA takes along the way about supplier assurance, with rationale.
// Open positions are still to decide; the quality agent reminds QA of them. Who decided and when is set by
// the database (0022).
import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { useRows, useTable } from "@/app/data";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { slug } from "@/domain/forms/engine";
import type { Position } from "@/domain/types";
import { formatDate } from "@/lib/format";
import { tr, trn } from "@/lib/i18n";
import { RowList } from "./parts";

export function PositionsStep({ editable }: { editable: boolean }) {
  const list = (useRows("positions", { order: { column: "sort" } }).data ?? []) as Position[];
  const [open, setOpen] = React.useState<Position | "new" | null>(null);
  const openCount = list.filter((p) => p.status === "open").length;
  return (
    <Section
      title={tr("Positions")}
      aside={
        editable ? (
          <Button variant="quiet" size="sm" onClick={() => setOpen("new")}>
            <Plus />
            {tr("Add position")}
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-[14px] text-muted">
        {tr("Decisions QA takes along the way about supplier assurance, with the rationale.")}{" "}
        {openCount ? trn(openCount, "{n} still open.", "{n} still open.") : tr("All decided.")}
      </p>
      <RowList>
        {list.map((p) => (
          <li key={p.id} className="flex flex-wrap items-start gap-3 px-4 py-3 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{tr(p.title)}</p>
              {p.question ? <p className="text-[13.5px] text-muted">{tr(p.question)}</p> : null}
              {p.status === "decided" ? (
                <>
                  <p className="mt-1.5 text-[14px]">{tr(p.value ?? "")}</p>
                  {p.rationale ? <p className="text-[13px] text-muted">{tr(p.rationale)}</p> : null}
                  <p className="mt-0.5 text-[12.5px] text-faint">
                    {[p.decided_by, p.decided_at ? formatDate(p.decided_at.slice(0, 10)) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </>
              ) : null}
            </div>
            <StatusPill tone={p.status === "open" ? "warn" : "good"}>
              {p.status === "open" ? tr("Open") : tr("Decided")}
            </StatusPill>
            {editable ? (
              <Button variant="quiet" size="sm" aria-label={tr("Edit")} onClick={() => setOpen(p)}>
                <Pencil />
              </Button>
            ) : null}
          </li>
        ))}
      </RowList>
      <PositionSheet value={open} onClose={() => setOpen(null)} list={list} />
    </Section>
  );
}

function PositionSheet({
  value,
  onClose,
  list,
}: {
  value: Position | "new" | null;
  onClose: () => void;
  list: Position[];
}) {
  const { insert, update } = useTable("positions");
  const [v, setV] = React.useState({ title: "", question: "", value: "", rationale: "" });
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!value) return;
    setError(null);
    setV(
      value === "new"
        ? { title: "", question: "", value: "", rationale: "" }
        : {
            title: tr(value.title),
            question: value.question ? tr(value.question) : "",
            value: value.value ? tr(value.value) : "",
            rationale: value.rationale ? tr(value.rationale) : "",
          },
    );
  }, [value]);
  if (!value) return null;
  const old = value === "new" ? null : value;
  const keep = (shown: string, stored: string | null | undefined) =>
    stored && shown === tr(stored) ? stored : shown.trim() || null;
  const save = async (status: "open" | "decided") => {
    if (!v.title.trim()) return setError(tr("Fill in the title."));
    if (status === "decided" && !v.value.trim()) return setError(tr("Fill in the decision."));
    const patch = {
      title: keep(v.title, old?.title) ?? v.title.trim(),
      question: keep(v.question, old?.question),
      value: keep(v.value, old?.value),
      rationale: keep(v.rationale, old?.rationale),
      status,
    };
    try {
      if (old) await update.mutateAsync({ id: old.id, patch });
      else {
        let key = slug(v.title).slice(0, 40) || "position";
        while (list.some((p) => p.key === key)) key += "_2";
        await insert.mutateAsync({ ...patch, key, sort: Math.max(0, ...list.map((p) => p.sort)) + 10 });
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={old ? tr("Position") : tr("Add position")}
      footer={
        <>
          <Button variant="secondary" onClick={() => void save("open")}>
            {old?.status === "decided" ? tr("Reopen") : tr("Save as open")}
          </Button>
          <Button onClick={() => void save("decided")}>{tr("Decide")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("Title")} htmlFor="pos-title">
          <Input id="pos-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </Field>
        <Field label={tr("Question")} htmlFor="pos-q">
          <Textarea
            id="pos-q"
            rows={2}
            value={v.question}
            onChange={(e) => setV({ ...v, question: e.target.value })}
          />
        </Field>
        <Field label={tr("Decision")} htmlFor="pos-v">
          <Textarea
            id="pos-v"
            rows={3}
            value={v.value}
            onChange={(e) => setV({ ...v, value: e.target.value })}
          />
        </Field>
        <Field label={tr("Rationale")} htmlFor="pos-r" error={error ?? undefined}>
          <Textarea
            id="pos-r"
            rows={3}
            value={v.rationale}
            onChange={(e) => setV({ ...v, rationale: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}
