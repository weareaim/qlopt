// Listeria decision tree per article (src/domain/listeria.ts, database guard in 0022). Answers come from QA or
// the supplier (portal); QA decides the outcome, which must follow from the answers. A change of an answer,
// shelf life, pH or aw voids the decision in the database.
import * as React from "react";
import { toast } from "sonner";
import { useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status";
import {
  answersOf,
  evaluateListeria,
  LISTERIA_OUTCOMES,
  LISTERIA_QUESTIONS,
  reasonText,
  visibleQuestions,
} from "@/domain/listeria";
import type { ListeriaAnswer, ListeriaQuestion, SupplierArticle } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function ListeriaPanel({
  article: given,
  canDecide,
  canAnswer,
}: {
  article: SupplierArticle;
  canDecide: boolean;
  canAnswer: boolean;
}) {
  const { me } = useReadySession();
  const article = (useRow("supplier_articles", given.id).data as SupplierArticle | undefined) ?? given;
  const rows = (useRows("listeria_answers", { eq: { article_id: article.id } }).data ??
    []) as ListeriaAnswer[];
  const answers = useTable("listeria_answers");
  const articles = useTable("supplier_articles");
  const a = answersOf(rows, article.id);
  const result = evaluateListeria(article, a);
  const shown = visibleQuestions(article, a);
  const decided = article.listeria_outcome ?? null;
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const answer = (q: ListeriaQuestion, value: boolean | null) =>
    run(async () => {
      const row = rows.find((r) => r.question_key === q);
      if (value === null) {
        if (row) await answers.remove.mutateAsync(row.id);
      } else if (row) await answers.update.mutateAsync({ id: row.id, patch: { value } });
      else await answers.insert.mutateAsync({ article_id: article.id, question_key: q, value, source: "qa" });
      if (decided && canDecide)
        await articles.update.mutateAsync({ id: article.id, patch: { listeria_outcome: null } });
    });
  const decide = (outcome: SupplierArticle["listeria_outcome"]) =>
    run(() =>
      articles.update.mutateAsync({
        id: article.id,
        patch: outcome
          ? {
              listeria_outcome: outcome,
              listeria_decided_by: me.full_name,
              listeria_decided_at: new Date().toISOString(),
            }
          : { listeria_outcome: null, listeria_decided_by: null, listeria_decided_at: null },
      }),
    );
  const info = LISTERIA_OUTCOMES[decided ?? result.outcome];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={info.tone === "neutral" ? "neutral" : info.tone}>{tr(info.label)}</StatusPill>
        {decided ? (
          <span className="text-[13px] text-muted">
            {tr("Decided by {name}, {date}", {
              name: article.listeria_decided_by ?? "-",
              date: formatDateTime(article.listeria_decided_at ?? null),
            })}
          </span>
        ) : result.outcome !== "incomplete" ? (
          <span className="text-[13px] text-muted">{tr("Follows from the answers, not yet decided")}</span>
        ) : null}
      </div>
      <p className="text-[13.5px] text-muted">{tr(info.consequence)}</p>
      {result.reasons.length ? (
        <ul className="list-disc pl-5 text-[13.5px]">
          {result.reasons.map((r) => {
            const x = reasonText(r);
            return <li key={r}>{tr(x.text, x.vars)}</li>;
          })}
        </ul>
      ) : null}
      {result.missing.includes("shelf_life") ? (
        <p className="text-[13.5px] text-warn">
          {article.ready_to_eat
            ? tr("Fill in the shelf life of the article to go on.")
            : tr("Set Ready-to-eat to yes above, fill in the shelf life and save to go on.")}
        </p>
      ) : null}

      <ol className="flex flex-col gap-3">
        {shown.map((key) => {
          const q = LISTERIA_QUESTIONS.find((x) => x.key === key)!;
          const v = a[key];
          const source = rows.find((r) => r.question_key === key)?.source;
          return (
            <li key={key} className="rounded-[var(--radius-control)] border border-line px-3 py-2.5">
              <p className="text-[14px]">
                <span className="mr-1.5 text-muted">{q.step}.</span>
                {tr(q.text)}
              </p>
              {q.help ? <p className="mt-0.5 text-[12.5px] text-muted">{tr(q.help)}</p> : null}
              <div className="mt-2 flex items-center gap-2">
                {([true, false] as const).map((val) => (
                  <button
                    key={String(val)}
                    type="button"
                    disabled={!canAnswer}
                    onClick={() => void answer(key, v === val ? null : val)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[13px]",
                      v === val
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-line text-foreground",
                      !canAnswer && "opacity-60",
                    )}
                  >
                    {val ? tr("Yes") : tr("No")}
                  </button>
                ))}
                {source === "supplier" ? (
                  <span className="text-[12.5px] text-muted">{tr("Answered by the supplier")}</span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {canDecide ? (
        <div className="flex gap-2">
          {decided ? (
            <Button variant="secondary" size="sm" onClick={() => void decide(null)}>
              {tr("Reopen")}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={result.outcome === "incomplete"}
              onClick={() => void decide(result.outcome as SupplierArticle["listeria_outcome"])}
            >
              {tr("Decide this outcome")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
