import { describe, expect, it } from "vitest";
import { evaluateListeria, listeriaApplies } from "./listeria";

const info = (shelf_life_days: number | null, ph: number | null = null, aw: number | null = null) => ({
  shelf_life_days,
  ph,
  aw,
});

describe("Listeria decision tree", () => {
  it("stops at the first yes of steps 1 to 3", () => {
    expect(evaluateListeria(info(10), { reduction: true }).outcome).toBe("not_rte");
    expect(evaluateListeria(info(10), { reduction: false, heat: true }).outcome).toBe("footnote4");
    expect(evaluateListeria(info(10), { reduction: false, heat: false, infant: true }).outcome).toBe(
      "category_1_1",
    );
    expect(evaluateListeria(info(10), { reduction: false }).missing).toEqual(["heat"]);
  });

  it("product information or answers can show the product does not support growth", () => {
    const no = { reduction: false, heat: false, infant: false };
    expect(evaluateListeria(info(4), no).outcome).toBe("no_growth");
    expect(evaluateListeria(info(20, 4.3), no).outcome).toBe("no_growth");
    expect(evaluateListeria(info(20, 4.9, 0.93), no).reasons).toEqual(["ph_aw:4.9:0.93"]);
    expect(evaluateListeria(info(20), { ...no, frozen: true }).outcome).toBe("no_growth");
  });

  it("only assesses ready-to-eat foods", () => {
    expect(listeriaApplies({ category: "chilled", ready_to_eat: true })).toBe(true);
    expect(listeriaApplies({ category: "chilled", ready_to_eat: null })).toBe(true);
    expect(listeriaApplies({ category: "chilled", ready_to_eat: false })).toBe(false);
    expect(listeriaApplies({ category: "packaging", ready_to_eat: null })).toBe(false);
    expect(evaluateListeria({ ...info(10), ready_to_eat: false }, {}).outcome).toBe("not_rte");
    // Known to be ready-to-eat: step 1 is answered, also against an older answer.
    expect(evaluateListeria({ ...info(10), ready_to_eat: true }, { reduction: true }).missing).toEqual([
      "heat",
    ]);
  });

  it("otherwise a study decides; without shelf life the tree waits", () => {
    const no = { reduction: false, heat: false, infant: false };
    expect(evaluateListeria(info(null), no).missing).toEqual(["shelf_life"]);
    expect(evaluateListeria(info(20), no)).toMatchObject({
      outcome: "incomplete",
      studyRequired: true,
      missing: ["study"],
    });
    expect(evaluateListeria(info(20), { ...no, study: true }).outcome).toBe("study_ok");
    expect(evaluateListeria(info(20), { ...no, study: false }).outcome).toBe("not_assured");
  });
});

describe("questions to show", async () => {
  const { visibleQuestions } = await import("./listeria");
  it("stops at the first yes and asks for a study only when needed", () => {
    expect(visibleQuestions(info(10), {})).toEqual(["reduction"]);
    expect(visibleQuestions(info(10), { reduction: false, heat: true })).toEqual(["reduction", "heat"]);
    const no = { reduction: false, heat: false, infant: false };
    expect(visibleQuestions(info(10), no)).toEqual([
      "reduction",
      "heat",
      "infant",
      "frozen",
      "no_growth",
      "study",
    ]);
    expect(visibleQuestions(info(3), no)).not.toContain("study");
    expect(visibleQuestions({ ...info(10), ready_to_eat: false }, no)).toEqual([]);
    expect(visibleQuestions({ ...info(10), ready_to_eat: true }, {})).toEqual(["heat"]);
  });
});
