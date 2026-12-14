// Portal: the supplier answers the Listeria questions for its own private label and processing articles.
// The customer decides; after that the answers are read only (database guard, 0022). Product data the supplier
// does not see (pH, aw) are left out here, so the study question can show up although the customer may not need it.
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { answersOf, LISTERIA_OUTCOMES, LISTERIA_QUESTIONS, visibleQuestions } from "@/domain/listeria";
import type { ListeriaQuestion, SupplierArticle } from "@/domain/types";
import type { PortalData } from "@/server/portal";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const asksListeria = (a: SupplierArticle) =>
  (a.product_type === "private_label" || a.product_type === "processing") &&
  a.category !== "packaging" &&
  a.category !== "cleaning";

export function PortalListeria({
  article,
  data,
  answer,
}: {
  article: SupplierArticle;
  data: PortalData;
  answer: (articleId: string, key: ListeriaQuestion, value: boolean | null) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const a = answersOf(data.listeria, article.id);
  const decided = article.listeria_outcome ?? null;
  const shown = visibleQuestions({ shelf_life_days: article.shelf_life_days, ph: null, aw: null }, a);
  const set = async (key: ListeriaQuestion, value: boolean | null) => {
    setBusy(true);
    try {
      await answer(article.id, key, value);
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
    } catch (e) {
      toast.error(tr(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3">
      <p className="text-[15px] font-medium">{tr("Listeria")}</p>
      <p className="mb-2 text-[13.5px] text-muted">
        {decided
          ? tr("{name} has assessed this product: {outcome}.", {
              name: data.organization.name,
              outcome: tr(LISTERIA_OUTCOMES[decided].label),
            })
          : tr("Answer these questions about the product. {name} assesses the answers.", {
              name: data.organization.name,
            })}
      </p>
      <ol className="flex flex-col gap-2.5">
        {shown.map((key) => {
          const q = LISTERIA_QUESTIONS.find((x) => x.key === key)!;
          const v = a[key];
          return (
            <li key={key}>
              <p className="text-[14px]">{tr(q.text)}</p>
              {q.help ? <p className="text-[12.5px] text-muted">{tr(q.help)}</p> : null}
              <div className="mt-1.5 flex gap-2">
                {([true, false] as const).map((val) => (
                  <button
                    key={String(val)}
                    type="button"
                    disabled={busy || Boolean(decided)}
                    onClick={() => void set(key, v === val ? null : val)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[13px]",
                      v === val ? "border-primary bg-primary text-primary-foreground" : "border-line",
                      (busy || decided) && "opacity-60",
                    )}
                  >
                    {val ? tr("Yes") : tr("No")}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
