import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  DEFAULT_METHOD as M,
  guessCategory,
  levelFromScore,
  levelFromText,
  methodProblem,
  planImport,
  rowsFromTable,
  withOutcome,
} from "./hazards";
import { readXlsx } from "./xlsx";
import type { Hazard, ProductGroup } from "./types";

const base = { organization_id: "o", created_at: "", updated_at: "" };
const group = (id: string, code: string, name: string): ProductGroup => ({
  ...base,
  id,
  code,
  name,
  description: null,
  external_ref: null,
  archived_at: null,
  archived_by: null,
});
const hazard = (id: string, groupId: string, name: string, extra: Partial<Hazard> = {}): Hazard => ({
  ...base,
  id,
  product_group_id: groupId,
  name,
  category: "microbiological",
  likelihood: 2,
  severity: 2,
  risk_level: "medium",
  risk_source: "score",
  risk_raw: "2 x 2 = 4",
  relevant: true,
  control: "supplier",
  rationale: null,
  source: "manual",
  external_ref: null,
  archived_at: null,
  archived_by: null,
  ...extra,
});

describe("outcome", () => {
  it("likelihood x severity against the thresholds", () => {
    expect(levelFromScore(1, 2, M)).toBe("low");
    expect(levelFromScore(1, 3, M)).toBe("medium");
    expect(levelFromScore(2, 3, M)).toBe("high");
  });
  it("reads a risk class written in the source", () => {
    expect(levelFromText("Hoog")).toBe("high");
    expect(levelFromText("oranje")).toBe("medium");
    expect(levelFromText("L")).toBe("low");
    expect(levelFromText("12")).toBeNull();
  });
  it("relevance follows the outcome and the method", () => {
    expect(withOutcome({ likelihood: 1, severity: 1 }, M)).toMatchObject({
      risk_level: "low",
      relevant: false,
    });
    expect(withOutcome({ likelihood: 3, severity: 3 }, M)).toMatchObject({
      risk_level: "high",
      relevant: true,
    });
    expect(withOutcome({ likelihood: 3, severity: 3 }, { ...M, secure_levels: ["high"] }).relevant).toBe(
      true,
    );
    expect(withOutcome({ likelihood: 2, severity: 2 }, { ...M, secure_levels: ["high"] }).relevant).toBe(
      false,
    );
  });
  it("a hand-set outcome keeps its level", () => {
    expect(
      withOutcome({ risk_source: "manual", risk_level: "high", likelihood: 1, severity: 1 }, M),
    ).toMatchObject({
      risk_level: "high",
      relevant: true,
    });
  });
  it("checks the method", () => {
    expect(methodProblem(M)).toBeNull();
    expect(methodProblem({ ...M, high_from: 3 })).not.toBeNull();
    expect(methodProblem({ ...M, high_from: 10 })).not.toBeNull();
    expect(methodProblem({ scale: 5, medium_from: 6, high_from: 15, secure_levels: ["high"] })).toBeNull();
  });
  it("guesses the kind of hazard", () => {
    expect(guessCategory(null, "Listeria monocytogenes")).toBe("microbiological");
    expect(guessCategory(null, "Glass splinters")).toBe("physical");
    expect(guessCategory("Allergeen", "Ei")).toBe("allergen");
    expect(guessCategory(null, "Ochratoxine A")).toBe("chemical");
  });
});

describe("reading a hazard analysis", () => {
  const table = [
    ["Gevaren- en risicoanalyse grondstoffen"],
    [],
    ["Code", "Productgroep", "Gevaar", "Soort", "Kans", "Ernst", "Onderbouwing"],
    ["PLUIM", "Pluimveevlees", "Salmonella", "Microbiologisch", "3", "3", "Vo. 2073/2005"],
    ["", "", "Glas", "Fysisch", "1", "2", ""],
    ["KRUID", "Kruiden", "Aflatoxine", "", "", "", ""],
  ];

  it("finds the header and fills empty product groups from the line above", () => {
    const rows = rowsFromTable(table)!;
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({
      groupCode: "PLUIM",
      groupName: "Pluimveevlees",
      hazard: "Glas",
      likelihood: 1,
    });
    expect(rows[0].notes).toBe("Vo. 2073/2005");
  });
  it("returns null without product group and hazard columns", () => {
    expect(
      rowsFromTable([
        ["a", "b"],
        ["1", "2"],
      ]),
    ).toBeNull();
  });

  it("plans new and existing groups and hazards, and removes nothing", () => {
    const groups = [group("g1", "PLUIM", "Pluimveevlees")];
    const hazards = [
      hazard("h1", "g1", "Salmonella"),
      hazard("h2", "g1", "Campylobacter"),
      hazard("h3", "g1", "Glas", { archived_at: "2026-01-01" }),
    ];
    const plan = planImport(rowsFromTable(table)!, groups, hazards, M);
    expect(plan.summary).toMatchObject({
      groupsNew: 1,
      groupsMatched: 1,
      hazardsNew: 1,
      hazardsUpdated: 1,
      hazardsRestored: 1,
    });
    expect(plan.summary).toMatchObject({ high: 1, low: 1, unknown: 1 });
    expect(plan.notInSource).toEqual([{ group: "Pluimveevlees", hazard: "Campylobacter" }]);
    expect(plan.groups.find((g) => !g.existing)?.code).toBe("KRUID");
    expect(plan.hazards.find((h) => h.existing?.id === "h3")?.values.archived_at).toBeNull();
  });
  it("keeps an outcome QA set by hand", () => {
    const groups = [group("g1", "PLUIM", "Pluimveevlees")];
    const hazards = [
      hazard("h1", "g1", "Salmonella", { risk_source: "manual", risk_level: "low", risk_raw: "Heated" }),
    ];
    const plan = planImport(rowsFromTable(table)!, groups, hazards, M);
    expect(plan.summary.keptManual).toBe(1);
    expect(plan.hazards[0].values.risk_level).toBeUndefined();
  });
  it("does not write likelihood or severity above the scale", () => {
    const plan = planImport(
      [{ groupName: "Rund", hazard: "E. coli", likelihood: 4, severity: 5, riskText: "Hoog" }],
      [],
      [],
      M,
    );
    expect(plan.summary.outOfScale).toBe(1);
    expect(plan.hazards[0].values).toMatchObject({ risk_level: "high", risk_source: "outcome" });
    expect(plan.hazards[0].values.likelihood).toBeUndefined();
  });
});

describe("Excel", () => {
  it("reads shared strings, inline strings, numbers and gaps", async () => {
    const zip = new JSZip();
    zip.file(
      "xl/workbook.xml",
      '<workbook><sheets><sheet name="G&amp;R" sheetId="1" r:id="rId1"/></sheets></workbook>',
    );
    zip.file(
      "xl/_rels/workbook.xml.rels",
      '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    );
    zip.file(
      "xl/sharedStrings.xml",
      "<sst><si><t>Productgroep</t></si><si><r><t>Gev</t></r><r><t>aar</t></r></si></sst>",
    );
    zip.file(
      "xl/worksheets/sheet1.xml",
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>Rund</t></is></c><c r="B3"><v>3</v></c></row></sheetData></worksheet>',
    );
    const sheets = await readXlsx(await zip.generateAsync({ type: "uint8array" }));
    expect(sheets[0].name).toBe("G&R");
    expect(sheets[0].rows[0]).toEqual(["Productgroep", "", "Gevaar"]);
    expect(sheets[0].rows[1]).toEqual([]);
    expect(sheets[0].rows[2]).toEqual(["Rund", "3"]);
  });
});
