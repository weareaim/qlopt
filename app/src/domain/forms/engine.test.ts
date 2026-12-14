import { describe, expect, it } from "vitest";
import {
  carryOver,
  changedFields,
  cleanAnswers,
  holds,
  isRecent,
  missingFields,
  type FormData,
  type HazardRow,
} from "./engine";
import {
  ALLERGEN_FORM,
  IB64_OPTIES,
  PPWR_FORM,
  SPECIFICATION_FORM,
  STANDARD_FORMS,
  needsQualityRequirements,
  specConditions,
} from "./standard";

describe("conditions", () => {
  it("is, not, has, filled, all, any and row-relative fields", () => {
    const d: FormData = { a: "Ja", m: ["x", "y"], "al.ei.ingredient": "Ja" };
    expect(holds({ field: "a", is: "Ja" }, d)).toBe(true);
    expect(holds({ field: "a", not: ["Ja", "N.v.t."] }, d)).toBe(false);
    expect(holds({ field: "m", has: "y" }, d)).toBe(true);
    expect(holds({ field: "b", filled: false }, d)).toBe(true);
    expect(
      holds(
        {
          all: [
            { field: "a", is: "Ja" },
            { field: "m", has: "z" },
          ],
        },
        d,
      ),
    ).toBe(false);
    expect(
      holds(
        {
          any: [
            { field: "a", is: "Nee" },
            { field: "m", has: "x" },
          ],
        },
        d,
      ),
    ).toBe(true);
    expect(holds({ field: "$row.ingredient", is: "Ja" }, d, "al.ei")).toBe(true);
    expect(holds({ field: "$row.ingredient", is: "Ja" }, d, "al.vis")).toBe(false);
  });

  it("asks the quality requirements only without a GFSI certificate", () => {
    expect(holds(needsQualityRequirements, {})).toBe(true);
    expect(holds(needsQualityRequirements, { "normen.brc.gecertificeerd": "Ja" })).toBe(false);
  });
});

describe("checking on submit", () => {
  it("hidden fields are never missing; shown ones are", () => {
    const step0 = { steps: [SPECIFICATION_FORM.steps[0]] };
    const producer = missingFields(step0, { dierlijk: "Nee", bedrijfstype: "Producent" }).map((m) => m.label);
    expect(producer).toEqual([]);
    const trader = missingFields(step0, { dierlijk: "Nee", bedrijfstype: "Handelaar" }).map((m) => m.label);
    expect(trader).toContain("Naam producent");
    expect(trader).toContain("Is uw bedrijf gecertificeerd voor BRC Global Standard Agents and Brokers?");
    expect(trader).not.toContain("EG-erkenningsnummer");
  });

  it("matrix: required columns per row, only when the row condition holds", () => {
    const step = { steps: [ALLERGEN_FORM.steps[1]] };
    const d: FormData = {};
    for (const k of ["tarwe-spelt-khorasan", "eieren"]) {
      d[`al.${k}.ingredient`] = "Nee";
      d[`al.${k}.zelfde_lijn`] = "Nee";
      d[`al.${k}.kruiscontact`] = "Nee";
    }
    d["al.eieren.ingredient"] = "Ja";
    const labels = missingFields(step, d).map((m) => m.label);
    expect(labels).toContain("Allergenen: Eieren"); // protein % missing
    expect(labels).toContain("Allergenen: Vis"); // not answered
    expect(labels).not.toContain("Allergenen: Tarwe, spelt, khorasan");
  });

  it("ticked rows: at least one, and their columns", () => {
    const step = { steps: [SPECIFICATION_FORM.steps[2]] };
    const none = missingFields(step, {}).map((m) => m.label);
    expect(none).toContain("Houdbaarheid en bewaarconditie per verpakkingswijze");
    const one = missingFields(step, { "houdbaarheid.vacuum.vt": "Ja" }).map((m) => m.label);
    expect(one).toContain("Houdbaarheid en bewaarconditie per verpakkingswijze: Vacuüm verpakt");
    expect(one).not.toContain("Houdbaarheid en bewaarconditie per verpakkingswijze: Krat met kratzak");
  });

  it("hazards: per hazard of the chosen groups; recent analyses with a documentation audit", () => {
    const register: HazardRow[] = [
      { id: "h1", group: "g1", groupName: "Vlees", name: "Listeria" },
      { id: "h2", group: "g2", groupName: "Kruiden", name: "Salmonella" },
    ];
    const step = { steps: [SPECIFICATION_FORM.steps[4]] };
    const base: FormData = {
      productgroepen: ["g1"],
      ib64_opties: IB64_OPTIES[4],
      omgeving_listeria: "Nee",
      omgeving_reden: "x",
    };
    let labels = missingFields(step, base, register, "2026-12-14").map((m) => m.label);
    expect(labels).toContain("Vlees: Listeria (reëel risico?)");
    expect(labels.some((l) => l.includes("Salmonella"))).toBe(false);
    const d = {
      ...base,
      "hz.h1.risico": "Ja",
      "hz.h1.beheersing": ["Uitvoeren analyses"],
      "hz.h1.frequentie": "Wekelijks",
    };
    labels = missingFields(step, d, register, "2026-12-14").map((m) => m.label);
    expect(labels).toContain("Vlees: Listeria (analyse-uitslag)");
    labels = missingFields(
      step,
      { ...d, "hz.h1.analyse": "p", "hz.h1.analyse_datum": "2026-01-02" },
      register,
      "2026-12-14",
    ).map((m) => m.label);
    expect(labels.some((l) => l.includes("ouder dan"))).toBe(true);
    expect(isRecent("2026-10-01", "2026-12-14")).toBe(true);
  });
});

describe("versions", () => {
  it("a new version keeps answers, not the signature or context", () => {
    expect(
      carryOver({ bedrijfstype: "Producent", datum: "2026-01-01", verklaring: "Ja", _type: "raw_material" }),
    ).toEqual({
      bedrijfstype: "Producent",
    });
  });

  it("lists what changed, ignoring the signature", () => {
    const changed = changedFields(
      PPWR_FORM,
      { rol: "Leverancier / handelaar", datum: "b" },
      { rol: "Fabrikant van de verpakking", datum: "a" },
    );
    expect(changed).toEqual(["U bent"]);
  });

  it("drops answers of hidden fields", () => {
    const d = cleanAnswers(PPWR_FORM, {
      rol: "Fabrikant van de verpakking",
      fabrikant: "X",
      soort: "Verzamelverpakking",
    });
    expect(d).toEqual({ rol: "Fabrikant van de verpakking", soort: "Verzamelverpakking" });
  });

  it("conditions for extra documents", () => {
    expect(specConditions({ ib64_opties: IB64_OPTIES[1], bedrijfstype: "Handelaar" })).toEqual({
      ib64_gfsi: true,
      animal_welfare: false,
      trader_without_ab: true,
    });
  });

  it("every field key is unique within its form", () => {
    for (const f of Object.values(STANDARD_FORMS)) {
      const keys = f.steps.flatMap((s) => s.fields.map((x) => x.key));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});
