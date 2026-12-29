// Decision tree for a Listeria monocytogenes shelf-life study, per article: NVWA handbook food microbiology,
// figure 1 (based on the EU guidance document on L. monocytogenes shelf-life studies) and Regulation (EC)
// 2073/2005 as it applies since 1 July 2026 (amended by Regulation (EU) 2024/2895: without substantiation the
// limit "not detected in 25 g" holds during the whole shelf life, no longer only until the product leaves the
// producer). The frozen rule in step 4 comes from the handbook (June 2025), not from the regulation. From Jan Posthumus' listeria.ts. The database applies the same tree (listeria_evaluate in
// 0027); QA decides, and the database refuses an outcome that does not follow from the answers.
// Texts are English source texts shown through tr().
import type { ListeriaAnswer, ListeriaOutcome, ListeriaQuestion, SupplierArticle } from "./types";

export const LISTERIA_QUESTIONS: { key: ListeriaQuestion; step: number; text: string; help: string }[] = [
  {
    key: "reduction",
    step: 1,
    text: "Is the product treated just before consumption so that Listeria is effectively reduced, given the use that can reasonably be expected?",
    help: "For example raw meat that is always cooked through. When in doubt: no (then it is a ready-to-eat food).",
  },
  {
    key: "heat",
    step: 2,
    text: "Does the product get a (heat) treatment without a chance of recontamination (for example in its final packaging), or does footnote 4 of Regulation 2073/2005, annex I, apply?",
    help: "Footnote 4: among others fresh uncut vegetables and fruit, bread, drinks, sugar, honey, confectionery, live bivalve molluscs, salt.",
  },
  {
    key: "infant",
    step: 3,
    text: "Is the product meant for infants or for special medical purposes?",
    help: "",
  },
  {
    key: "frozen",
    step: 4,
    text: "Is the product kept frozen, with a shelf life of less than 5 days after thawing?",
    help: "Not answered counts as no.",
  },
  {
    key: "no_growth",
    step: 4,
    text: "Is it scientifically substantiated that no growth above 100 cfu/g can occur in the product?",
    help: "Not answered counts as no.",
  },
  {
    key: "study",
    step: 5,
    text: "Is there a shelf-life study (predictive model, historical data or challenge test) showing that Listeria does not grow above 100 cfu/g during the shelf life?",
    help: "The producer must be able to show this to the NVWA. The report must hold the parts of §5.3 of the handbook. QA assesses the study.",
  },
];

export type ListeriaState = ListeriaOutcome | "incomplete";

export const LISTERIA_OUTCOMES: Record<
  ListeriaState,
  { label: string; consequence: string; tone: "good" | "warn" | "bad" | "neutral" }
> = {
  not_rte: {
    label: "Not a ready-to-eat food",
    consequence: "No shelf-life study needed. Food safety is assured through HACCP.",
    tone: "good",
  },
  footnote4: {
    label: "Treated without recontamination / footnote 4",
    consequence: "No shelf-life study. End product testing is not useful; environmental sampling is.",
    tone: "good",
  },
  category_1_1: {
    label: "Category 1.1 (infants / medical)",
    consequence:
      "Listeria not detected in 25 g (n=10, c=0) during the shelf life (Regulation 2073/2005 annex I, category 1.1).",
    tone: "warn",
  },
  no_growth: {
    label: "Does not support growth (category 1.3)",
    consequence:
      "At most 100 cfu/g during the shelf life. Verification of raw materials, end product, process control and environment.",
    tone: "good",
  },
  study_ok: {
    label: "Shelf life substantiated by a study",
    consequence:
      "At most 100 cfu/g during the shelf life (category 1.2, possibly with an intermediate limit).",
    tone: "good",
  },
  not_assured: {
    label: "Shelf life not assured",
    consequence:
      "Category 1.2 without substantiation: Listeria not detected in 25 g (n=5, c=0) during the whole shelf life, also once the product is on the market. Batches that are not known to meet this may not be sold.",
    tone: "bad",
  },
  incomplete: {
    label: "Incomplete",
    consequence: "Information is missing to go through the decision tree.",
    tone: "neutral",
  },
};

export type ListeriaResult = {
  outcome: ListeriaState;
  /** What must be answered now to get further. */
  missing: (ListeriaQuestion | "shelf_life")[];
  /** Why the product does not support growth (step 4). */
  reasons: string[];
  /** Ask the supplier for a shelf-life study. */
  studyRequired: boolean;
};

/** The assessment is only for ready-to-eat foods; as long as that is not known, step 1 of the tree asks. */
export const listeriaApplies = (a: Pick<SupplierArticle, "category" | "ready_to_eat">) =>
  a.category !== "packaging" && a.category !== "cleaning" && a.ready_to_eat !== false;

type Info = Pick<SupplierArticle, "shelf_life_days" | "ph" | "aw" | "ready_to_eat">;
type Answers = Partial<Record<ListeriaQuestion, boolean>>;

/** Step 4 from product information: shelf life under 5 days, or pH/aw limits of Regulation 2073/2005 (footnote 8). */
export function productInfoReasons(p: Info): string[] {
  const r: string[] = [];
  const ph = p.ph === null ? null : Number(p.ph);
  const aw = p.aw === null ? null : Number(p.aw);
  if (p.shelf_life_days !== null && p.shelf_life_days < 5) r.push(`shelf_life:${p.shelf_life_days}`);
  if (ph !== null && ph <= 4.4) r.push(`ph:${ph}`);
  if (aw !== null && aw <= 0.92) r.push(`aw:${aw}`);
  if (ph !== null && aw !== null && ph <= 5.0 && aw <= 0.94 && !(ph <= 4.4) && !(aw <= 0.92))
    r.push(`ph_aw:${ph}:${aw}`);
  return r;
}

export function evaluateListeria(p: Info, a: Answers): ListeriaResult {
  const base = { reasons: [] as string[], studyRequired: false };
  // The article itself may already say whether it is ready-to-eat; that goes before the answer to step 1.
  const reduction = p.ready_to_eat == null ? a.reduction : !p.ready_to_eat;
  if (reduction === undefined) return { ...base, outcome: "incomplete", missing: ["reduction"] };
  if (reduction) return { ...base, outcome: "not_rte", missing: [] };
  if (a.heat === undefined) return { ...base, outcome: "incomplete", missing: ["heat"] };
  if (a.heat) return { ...base, outcome: "footnote4", missing: [] };
  if (a.infant === undefined) return { ...base, outcome: "incomplete", missing: ["infant"] };
  if (a.infant) return { ...base, outcome: "category_1_1", missing: [] };
  const reasons = productInfoReasons(p);
  if (a.frozen) reasons.push("frozen");
  if (a.no_growth) reasons.push("no_growth");
  if (reasons.length) return { reasons, studyRequired: false, outcome: "no_growth", missing: [] };
  if (p.shelf_life_days === null) return { ...base, outcome: "incomplete", missing: ["shelf_life"] };
  if (a.study === undefined)
    return { reasons, studyRequired: true, outcome: "incomplete", missing: ["study"] };
  return { reasons, studyRequired: true, outcome: a.study ? "study_ok" : "not_assured", missing: [] };
}

/** A reason code from productInfoReasons as an English text with values (shown through tr). */
export function reasonText(code: string): { text: string; vars: Record<string, string> } {
  const [kind, x, y] = code.split(":");
  switch (kind) {
    case "shelf_life":
      return { text: "Shelf life {n} days (under 5 days)", vars: { n: x } };
    case "ph":
      return { text: "pH {ph} at most 4.4", vars: { ph: x } };
    case "aw":
      return { text: "aw {aw} at most 0.92", vars: { aw: x } };
    case "ph_aw":
      return { text: "pH {ph} at most 5.0 and aw {aw} at most 0.94", vars: { ph: x, aw: y } };
    case "frozen":
      return { text: "Frozen, under 5 days shelf life after thawing", vars: {} };
    default:
      return { text: "Scientifically substantiated: no growth above 100 cfu/g", vars: {} };
  }
}

export function answersOf(
  rows: Pick<ListeriaAnswer, "article_id" | "question_key" | "value">[],
  articleId: string,
) {
  return Object.fromEntries(
    rows.filter((r) => r.article_id === articleId).map((r) => [r.question_key, r.value]),
  ) as Partial<Record<ListeriaQuestion, boolean>>;
}

/**
 * The articles whose tree reaches step 5: the supplier is asked for the shelf-life study. Only private label
 * and further processing, the articles whose Listeria questions are asked.
 */
export function studyArticles(
  articles: SupplierArticle[],
  answers: Pick<ListeriaAnswer, "article_id" | "question_key" | "value">[],
): string[] {
  return articles
    .filter(
      (a) =>
        (a.product_type === "private_label" || a.product_type === "processing") &&
        listeriaApplies(a) &&
        evaluateListeria(a, answersOf(answers, a.id)).studyRequired,
    )
    .map((a) => a.id);
}

/** The questions to show: up to and including the first one that ends the tree, plus the study when asked. */
export function visibleQuestions(article: Info, a: Partial<Record<ListeriaQuestion, boolean>>) {
  const r = evaluateListeria(article, a);
  const out: ListeriaQuestion[] = [];
  if (article.ready_to_eat === false) return out;
  for (const q of ["reduction", "heat", "infant"] as const) {
    if (q === "reduction" && article.ready_to_eat) continue;
    out.push(q);
    if (a[q] !== false) return out;
  }
  out.push("frozen", "no_growth");
  if (r.studyRequired) out.push("study");
  return out;
}

/** Texts shown through tr(), for the translation check. */
export const listeriaTexts = () => [
  ...LISTERIA_QUESTIONS.flatMap((q) => [q.text, q.help].filter(Boolean)),
  ...Object.values(LISTERIA_OUTCOMES).flatMap((o) => [o.label, o.consequence]),
  ...["shelf_life:1", "ph:1", "aw:1", "ph_aw:1:1", "frozen", "no_growth"].map((c) => reasonText(c).text),
];
