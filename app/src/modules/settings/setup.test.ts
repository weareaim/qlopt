// The settings per module: every setting has exactly one home, and statuses follow from the data.
import { describe, expect, it } from "vitest";
import { RULES } from "@/agent/rules";
import { LISTS } from "./lists";
import {
  OLD_TABS,
  SETUP,
  moduleByKey,
  moduleProgress,
  nextStep,
  stepStatus,
  type PanelId,
  type SetupFacts,
} from "./setup";

const ALL_PANELS: PanelId[] = [
  "org-details",
  "org-language",
  "org-standards",
  "people",
  "roles",
  "agent-intro",
  "agent-all",
  "data-sources",
  "api-keys",
  "limit-sets",
  "control-points",
  "hazard-analysis",
  "goods-in-basis",
  "supplier-start",
  "supplier-types",
  "supplier-documents",
  "supplier-forms",
  "supplier-import",
  "supplier-positions",
  "supplier-reminders",
  "mv-questions",
  "mv-checks",
  "mv-roles",
  "doc-chapters",
];

const steps = SETUP.flatMap((m) => m.steps.map((s) => ({ module: m.key, ...s })));
const homes = steps.filter((s) => !s.repeat);

const empty: SetupFacts = {
  org: { name: "Bakkerij", legal_name: null, sites: [], standards: [] },
  lists: {},
  activePeople: 1,
  limitSets: 0,
  controlPoints: 0,
  productGroups: 0,
  supplierTypes: 0,
  documentTypes: 0,
  suppliers: 0,
  chapters: 0,
  openPositions: 0,
};

describe("settings per module", () => {
  it("gives every list exactly one home", () => {
    for (const l of LISTS) {
      const found = homes.filter((s) => s.kind.type === "list" && s.kind.listKey === l.key);
      expect(
        found.map((s) => s.module),
        l.key,
      ).toHaveLength(1);
    }
  });

  it("gives every agent rule exactly one home", () => {
    for (const r of RULES) {
      const found = homes.filter((s) => s.kind.type === "rules" && s.kind.ruleKeys.includes(r.key));
      expect(
        found.map((s) => s.module),
        r.key,
      ).toHaveLength(1);
    }
  });

  it("gives every settings screen exactly one home", () => {
    for (const p of ALL_PANELS.filter((x) => x !== "agent-all")) {
      const found = homes.filter((s) => s.kind.type === "panel" && s.kind.panel === p);
      expect(
        found.map((s) => s.module),
        p,
      ).toHaveLength(1);
    }
  });

  it("shows all agent rules together once, as an overview", () => {
    const found = steps.filter((s) => s.kind.type === "panel" && s.kind.panel === "agent-all");
    expect(found).toHaveLength(1);
    expect(found[0].repeat).toBe(true);
  });

  it("uses unique module and step keys", () => {
    expect(new Set(SETUP.map((m) => m.key)).size).toBe(SETUP.length);
    for (const m of SETUP) expect(new Set(m.steps.map((s) => s.key)).size, m.key).toBe(m.steps.length);
  });

  it("explains every step", () => {
    for (const s of steps) {
      expect(s.title().length, `${s.module}/${s.key}`).toBeGreaterThan(0);
      expect(s.what().length, `${s.module}/${s.key}`).toBeGreaterThan(20);
    }
  });

  it("sends old tab links to a module that exists", () => {
    for (const [tab, to] of Object.entries(OLD_TABS)) {
      if (!to.module) continue;
      const m = moduleByKey(to.module);
      expect(m, tab).toBeDefined();
      if (to.step)
        expect(
          m!.steps.some((s) => s.key === to.step),
          tab,
        ).toBe(true);
    }
  });

  it("derives step status from the data", () => {
    const lab = moduleByKey("lab")!;
    const limits = lab.steps.find((s) => s.key === "limit-sets")!;
    expect(stepStatus(limits, empty)).toBe("open");
    expect(stepStatus(limits, { ...empty, limitSets: 2 })).toBe("done");
    const rules = lab.steps.find((s) => s.key === "agent")!;
    expect(stepStatus(rules, empty)).toBe("optional");
  });

  it("counts a repeated step only where the setting lives", () => {
    const suppliers = moduleByKey("suppliers")!;
    const haccp = moduleByKey("haccp")!;
    const withGroups = { ...empty, productGroups: 3 };
    expect(moduleProgress(haccp, withGroups).done).toBe(1);
    expect(suppliers.steps.find((s) => s.key === "hazards")!.repeat).toBe(true);
    expect(moduleProgress(suppliers, withGroups).total).toBe(
      suppliers.steps.filter((s) => s.check && !s.repeat).length,
    );
  });

  it("points to the first open step in a module that is on", () => {
    const n = nextStep(empty, {});
    expect(n?.module.key).toBe("organisation");
    expect(n?.step.key).toBe("details");
    const done: SetupFacts = {
      ...empty,
      org: { name: "Bakkerij", legal_name: null, sites: ["Elburg"], standards: ["IFS Food 8"] },
      lists: { department: 2, complaint_category: 4 },
      activePeople: 3,
    };
    expect(nextStep(done, {})?.module.key).toBe("holds");
    expect(nextStep(done, { holds: false })?.module.key).toBe("lab");
  });
});
