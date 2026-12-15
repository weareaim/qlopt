import { describe, expect, it } from "vitest";
import { positionBetween, stageTotals, websiteHref } from "./crm";

describe("stageTotals", () => {
  it("telt aantallen en bedragen per status, ook lege kolommen", () => {
    const t = stageTotals([
      { stage: "kans", amount_once: 19750, amount_monthly: null },
      { stage: "kans", amount_once: null, amount_monthly: 250 },
      { stage: "deal", amount_once: 10000, amount_monthly: 100 },
    ]);
    expect(t.map((x) => x.stage)).toEqual(["kans", "offerte", "deal", "afgewezen"]);
    expect(t[0]).toEqual({ stage: "kans", count: 2, once: 19750, monthly: 250 });
    expect(t[1].count).toBe(0);
    expect(t[2].once).toBe(10000);
  });
});

describe("positionBetween", () => {
  it("kiest een positie tussen de buren", () => {
    expect(positionBetween(null, null)).toBe(1000);
    expect(positionBetween(null, 500)).toBe(-500);
    expect(positionBetween(500, null)).toBe(1500);
    expect(positionBetween(1000, 2000)).toBe(1500);
  });
});

describe("websiteHref", () => {
  it("voegt https toe als het ontbreekt", () => {
    expect(websiteHref("qlopt-kwaliteit.nl")).toBe("https://qlopt-kwaliteit.nl");
    expect(websiteHref("http://x.nl")).toBe("http://x.nl");
  });
});
