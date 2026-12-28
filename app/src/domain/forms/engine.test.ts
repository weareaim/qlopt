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
  CHAIN,
  chainAnswers,
  IB64_OPTIES,
  specificationValidUntil,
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
    // One result, uploaded once, for the group of this hazard; too old counts as missing.
    const withResult: FormData = {
      ...d,
      "hz.analyses": ["a1"],
      "hz.file.a1": "org/supplier-documents/s/x/uitslag.pdf",
      "hz.groep.a1": "g1",
      "hz.datum.a1": "2026-01-02",
      "hz.h1.analyse": ["a1"],
    };
    const check = (x: FormData) => missingFields(step, x, register, "2026-12-14").map((m) => m.label);
    expect(check(withResult).some((l) => l.includes("ouder dan"))).toBe(true);
    expect(check({ ...withResult, "hz.datum.a1": "2026-11-20" }).some((l) => l.startsWith("Vlees"))).toBe(
      false,
    );
    // A result of another product group does not count.
    expect(check({ ...withResult, "hz.datum.a1": "2026-11-20", "hz.groep.a1": "g2" })).toContain(
      "Vlees: Listeria (analyse-uitslag)",
    );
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

  it("a chain assurance system asks which one, its certificate, scope and an expiry date to come", () => {
    const step = { steps: SPECIFICATION_FORM.steps.filter((s) => s.key === "borging") };
    const open = (d: Record<string, string>) =>
      missingFields(
        step,
        { ib64_opties: IB64_OPTIES[0], omgeving_listeria: "Nee", omgeving_reden: "x", ...d },
        [],
        "2026-12-28",
      ).map((m) => m.label);
    expect(open({})).toEqual([
      "Welke?",
      "Certificaat van het ketengarantiesysteem",
      "Scope van het certificaat",
      "Certificaat geldig tot",
    ]);
    const filled = { [CHAIN.file]: "x.pdf", [CHAIN.scope]: "Kruiden", [CHAIN.until]: "2027-06-30" };
    expect(open({ ...filled, [CHAIN.system]: "Riskplaza" })).toEqual([]);
    expect(open({ ...filled, [CHAIN.system]: "Anders" })).toEqual(["Anders, namelijk"]);
    expect(open({ ...filled, [CHAIN.system]: "Riskplaza", [CHAIN.until]: "2026-12-27" })).toEqual([
      "Certificaat geldig tot (deze datum is verstreken)",
    ]);
    expect(open({ ib64_opties: IB64_OPTIES[2] })).toEqual([]);
  });

  it("the specification is valid no longer than the chain certificate", () => {
    const d = { ib64_opties: IB64_OPTIES[0], [CHAIN.system]: "Riskplaza", [CHAIN.until]: "2027-06-30" };
    expect(specificationValidUntil(d, 36, "2026-12-28")).toBe("2027-06-30");
    expect(specificationValidUntil({ ...d, [CHAIN.until]: "2031-01-01" }, 36, "2026-12-28")).toBe(
      "2029-12-28",
    );
    expect(specificationValidUntil({ ...d, ib64_opties: IB64_OPTIES[2] }, 36, "2026-12-28")).toBeNull();
  });

  it("what was read fills in the answers, but never overrules the chosen system", () => {
    const read = {
      matches: true,
      reason: "",
      system: "GMP+ FSA",
      holder: "X",
      scope: "Handel",
      valid_until: "2027-06-30",
    };
    const both = { [CHAIN.scope]: "Handel", [CHAIN.until]: "2027-06-30" };
    expect(chainAnswers(read, {})).toEqual({ ...both, [CHAIN.system]: "Anders", [CHAIN.other]: "GMP+ FSA" });
    expect(chainAnswers({ ...read, system: "RiskPlaza+" }, {})).toEqual({
      ...both,
      [CHAIN.system]: "Riskplaza",
    });
    expect(chainAnswers(read, { [CHAIN.system]: "Riskplaza" })).toEqual(both);
    expect(chainAnswers({ ...read, matches: false }, {})).toEqual({});
  });

  it("conditions for extra documents", () => {
    expect(specConditions({ ib64_opties: IB64_OPTIES[1], bedrijfstype: "Handelaar" })).toEqual({
      ib64_gfsi: true,
      animal_welfare: false,
      no_gfsi: true,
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

describe("languages", () => {
  it("every text of the standard forms has an English version", async () => {
    const { FORM_EN } = await import("./en");
    const { COMPANY_FORM } = await import("./standard");
    const { HAZARD_CONTROL, HAZARD_FREQ, JNN } = await import("./engine");
    const missing: string[] = [];
    const need = (s?: string) => {
      if (s && s.trim() && !(s in FORM_EN)) missing.push(s);
    };
    const field = (f: Record<string, unknown>) => {
      need(f.label as string);
      need(f.help as string);
      need(f.info as string);
      need(f.unit as string);
      for (const x of (f.text as string[]) ?? []) need(x);
      for (const x of (f.options as string[]) ?? []) need(x);
      for (const r of (f.rows as { label: string; help?: string }[]) ?? []) {
        need(r.label);
        need(r.help);
      }
      for (const c of (f.cols as Record<string, unknown>[]) ?? []) field(c);
    };
    for (const form of [...Object.values(STANDARD_FORMS), COMPANY_FORM]) {
      need(form.title);
      need(form.submitNote);
      for (const st of form.steps) {
        need(st.title);
        need(st.intro);
        need(st.uploads?.intro);
        for (const f of st.fields) field(f as never);
      }
    }
    for (const x of [...HAZARD_CONTROL, ...HAZARD_FREQ, ...JNN]) need(x);
    expect(missing).toEqual([]);
  });
});

describe("pre-filling", () => {
  it("never proposes declarations, signatures or files, and checks options", async () => {
    const { prefillTargets, fitProposal } = await import("./engine");
    const targets = prefillTargets(SPECIFICATION_FORM);
    const keys = targets.map((t) => t.key);
    expect(keys).toContain("bedrijfstype");
    expect(keys).toContain("normen.brc.door");
    expect(keys).not.toContain("onderteken_akkoord");
    expect(keys).not.toContain("onderteken_naam");
    expect(keys).not.toContain("geen_ggo");
    expect(keys).not.toContain("normen.brc.certificaat");
    expect(keys).not.toContain("productgroepen");
    const type = targets.find((t) => t.key === "bedrijfstype")!;
    expect(fitProposal(type, "Handelaar")).toBe("Handelaar");
    expect(fitProposal(type, "Groothandel")).toBeNull();
    expect(
      fitProposal(
        targets.find((t) => t.key === "normen.brc.geldig_tot")!,
        "31-12-2027",
      ),
    ).toBeNull();
  });
});

describe("per organisation", () => {
  it("hidden questions are not asked and not required", async () => {
    const { withHidden } = await import("./engine");
    const form = withHidden(SPECIFICATION_FORM, ["beter_leven", "beter_leven_sterren", "eg_nummer"]);
    const keys = form.steps.flatMap((s) => s.fields.map((f) => f.key));
    expect(keys).not.toContain("beter_leven");
    const step0 = { steps: [form.steps[0]] };
    const labels = missingFields(step0, { dierlijk: "Ja", bedrijfstype: "Producent" }).map((m) => m.label);
    expect(labels).toEqual([]);
  });
});

describe("hidden answer options", async () => {
  const { withHidden, optionKey } = await import("./engine");
  const form = {
    steps: [
      {
        key: "s",
        title: "S",
        fields: [{ type: "radio" as const, key: "q", label: "Q", options: ["a", "b"] }],
      },
    ],
  };
  it("leaves out options the organisation does not offer, but never all of them", () => {
    const one = withHidden(form, [optionKey("q", "a")]);
    expect((one.steps[0].fields[0] as { options: string[] }).options).toEqual(["b"]);
    const all = withHidden(form, [optionKey("q", "a"), optionKey("q", "b")]);
    expect((all.steps[0].fields[0] as { options: string[] }).options).toEqual(["a", "b"]);
  });
});
