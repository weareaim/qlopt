// Rules of the machine validation, ported from Jan Posthumus' dossier-rules.test.ts.
import { describe, expect, it } from "vitest";
import {
  STANDARD_TEMPLATE as T,
  classOf,
  decidingIndex,
  forRole,
  missingRequired,
  missingSignoffs,
  newDossier,
  progressOf,
  relevantItemKeys,
  releaseBlockers,
} from "./machine-validation";
import type { MvTemplate } from "./types";

const keys = T.questions.map((q) => q.key);
const answers = (yes: number | null) => Object.fromEntries(keys.map((k, i) => [k, yes === i]));

describe("the decision questions set the class", () => {
  it("question 1 or 2 yes gives class A", () => {
    expect(classOf(T, answers(0))).toBe("A");
    expect(classOf(T, answers(1))).toBe("A");
  });
  it("question 3 or 4 yes gives class B", () => {
    expect(classOf(T, answers(2))).toBe("B");
    expect(classOf(T, answers(3))).toBe("B");
  });
  it("question 5 or 6 yes gives class C", () => {
    expect(classOf(T, answers(4))).toBe("C");
    expect(classOf(T, answers(5))).toBe("C");
  });
  it("the first yes from the top decides", () => {
    expect(classOf(T, { ...answers(5), [keys[2]]: true })).toBe("B");
    expect(decidingIndex(T, { ...answers(5), [keys[2]]: true })).toBe(2);
  });
  it("no yes gives no class", () => {
    expect(classOf(T, answers(null))).toBeNull();
    expect(classOf(T, {})).toBeNull();
  });
});

describe("checks per class", () => {
  it("class C needs the basic release, cleaning and HACCP review only", () => {
    const groups = new Set(relevantItemKeys(T, "C").map((k) => k.split(".")[0]));
    expect([...groups]).toEqual(["release", "cleaning", "haccp"]);
  });
  it("class A and B need every group", () => {
    const all = T.groups.flatMap((g) => g.items.map((i) => i.key));
    expect(relevantItemKeys(T, "A")).toEqual(all);
    expect(relevantItemKeys(T, "B")).toEqual(all);
  });
  it("item keys are unique", () => {
    const all = T.groups.flatMap((g) => g.items.map((i) => i.key));
    expect(new Set(all).size).toBe(all.length);
  });
  it("progress counts only checks of the class", () => {
    const checks = {
      "release.identified": { status: "ok" as const },
      "functional.criteria": { status: "nok" as const },
    };
    const c = progressOf(T, checks, "C");
    expect(c.answered).toBe(1);
    expect(c.nok).toBe(0);
    expect(progressOf(T, checks, "A").nok).toBe(1);
  });
});

describe("release", () => {
  const complete = (cls: "A" | "B" | "C", status: "ok" | "nok" = "ok") =>
    Object.fromEntries(relevantItemKeys(T, cls).map((k) => [k, { status }]));
  const allSigned = T.signoffs.map((s) => ({ discipline: s.key }));
  const base = { ...newDossier(), decision: answers(4), qa_conclusion: "Fine", release_conditions: null };

  it("management signs only for class A", () => {
    expect(
      missingSignoffs(
        T,
        "C",
        allSigned.filter((s) => s.discipline !== "management"),
      ),
    ).toEqual([]);
    expect(
      missingSignoffs(
        T,
        "A",
        allSigned.filter((s) => s.discipline !== "management"),
      ).map((s) => s.key),
    ).toEqual(["management"]);
  });
  it("a complete class C dossier can be released", () => {
    expect(releaseBlockers({ ...base, checks: complete("C") }, "released", allSigned, 0)).toEqual([]);
  });
  it("a NOK or an open action blocks a plain release, not a conditional one", () => {
    const v = { ...base, checks: complete("C", "nok"), release_conditions: "Guard first" };
    expect(releaseBlockers(v, "released", allSigned, 1).map((b) => b.kind)).toEqual(["nok", "open_actions"]);
    expect(releaseBlockers(v, "conditional", allSigned, 1)).toEqual([]);
  });
  it("a conditional release needs the conditions", () => {
    expect(
      releaseBlockers({ ...base, checks: complete("C") }, "conditional", allSigned, 0).map((b) => b.kind),
    ).toEqual(["conditions"]);
  });
  it("missing checks, sign-offs and the conclusion are reported", () => {
    const kinds = releaseBlockers({ ...base, checks: {}, qa_conclusion: " " }, "released", [], 0).map(
      (b) => b.kind,
    );
    expect(kinds).toEqual(["unanswered", "signoffs", "conclusion"]);
  });
  it("not releasing only needs the conclusion", () => {
    expect(releaseBlockers({ ...base, decision: {}, checks: {} }, "rejected", [], 3)).toEqual([]);
  });
  it("a new dossier copies the template", () => {
    const d = newDossier();
    expect(d.template).toEqual(T);
    expect(d.template).not.toBe(T);
  });
});

describe("required questions and roles (Jan's machine app)", () => {
  const t: MvTemplate = {
    ...T,
    fields: T.fields.map((f) => (f.key === "serial" ? { ...f, required: true, roles: ["technical"] } : f)),
    questions: T.questions.map((q, i) => (i === 0 || i === 5 ? { ...q, required: true } : q)),
    groups: T.groups.map((g) => ({
      ...g,
      items: g.items.map((it, n) => (n === 0 ? { ...it, required: true, roles: ["qa"] } : it)),
    })),
  };
  const yesC = { ...answers(4), [keys[0]]: false };
  const firstKeys = t.groups.filter((g) => !g.classes || g.classes.includes("C")).map((g) => g.items[0].key);

  it("a required field needs a value", () => {
    const missing = missingRequired(t, { serial: " " }, yesC, {});
    expect(missing.filter((m) => m.part === "field").map((m) => m.key)).toEqual(["serial"]);
    expect(missingRequired(t, { serial: "SN 1" }, yesC, {}).some((m) => m.part === "field")).toBe(false);
  });
  it("a required question is needed up to the question that sets the class", () => {
    const q = (d: Record<string, boolean | null>) =>
      missingRequired(t, {}, d, {})
        .filter((m) => m.part === "question")
        .map((m) => m.key);
    expect(q({ [keys[4]]: true })).toEqual([keys[0]]);
    expect(q(yesC)).toEqual([]);
    expect(q({})).toEqual([keys[0], keys[5]]);
  });
  it("a required check needs a remark or an attachment, only in groups of the class", () => {
    const checks = (c: object) =>
      missingRequired(t, { serial: "x" }, yesC, Object.fromEntries(firstKeys.map((k) => [k, c])));
    expect(checks({ status: "ok" }).map((m) => m.key)).toEqual(firstKeys);
    expect(checks({ status: "ok", evidence: "Photo" })).toEqual([]);
    expect(checks({ status: "ok", files: [{ path: "x", name: "x", size: 1, mime: null }] })).toEqual([]);
  });
  it("blocks release, not rejection", () => {
    const v = {
      template: t,
      fields: {},
      decision: yesC,
      checks: {},
      qa_conclusion: "x",
      release_conditions: "y",
    };
    expect(releaseBlockers(v, "conditional", [], 0).map((b) => b.kind)).toContain("required");
    expect(releaseBlockers(v, "rejected", [], 0)).toEqual([]);
  });
  it("the role filter shows only the parts of that role", () => {
    expect(forRole({ roles: ["qa"] }, "qa")).toBe(true);
    expect(forRole({ roles: ["qa"] }, "technical")).toBe(false);
    expect(forRole({}, null)).toBe(true);
  });
});
