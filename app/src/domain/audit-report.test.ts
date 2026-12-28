import { describe, expect, it } from "vitest";
import { auditCounts, auditPrompt, auditSubjects, cleanAuditCheck, sameSubjects } from "./audit-report";

const groups = [
  { id: "g1", name: "Kruiden", description: "gedroogd", articles: ["Paprikapoeder"] },
  { id: "g2", name: "Vlees" },
];
const register = [
  { id: "h1", group: "g1", groupName: "Kruiden", name: "Salmonella" },
  { id: "h2", group: "g1", groupName: "Kruiden", name: "Aflatoxine" },
  { id: "h3", group: "g2", groupName: "Vlees", name: "Listeria" },
];
const subjects = auditSubjects({ productgroepen: ["g1"] }, groups, register);

describe("first check of an audit report", () => {
  it("looks for the supplier's own raw materials and their hazards only", () => {
    expect(subjects.map((s) => `${s.id} ${s.name}`)).toEqual([
      "G1 Kruiden",
      "H2 Salmonella",
      "H3 Aflatoxine",
    ]);
    expect(auditPrompt(subjects)).toContain("Kruiden (gedroogd; Paprikapoeder)");
    const other = auditSubjects({ overige_groep: "Noten", "hz.o1.naam": "Allergenen" }, groups, register);
    expect(other.map((s) => s.name)).toEqual(["Noten", "Allergenen"]);
    expect(auditSubjects({}, groups, register)).toEqual([]);
  });

  it("never counts as found without words from the report, and reports what the AI skipped", () => {
    const line = (id: string, status: string, quote: string | null, page: unknown = 4) => ({
      id,
      status,
      quote,
      page,
      note: null,
    });
    const check = cleanAuditCheck(
      {
        matches: true,
        complete: true,
        reason: "ok",
        audit_date: "3 mei",
        lines: [
          line("G1", "covered", "dried herbs"),
          line("H2", "covered", null, 0),
          line("H9", "covered", "x"),
        ],
      },
      subjects,
    );
    expect(check.lines.map((l) => [l.name, l.status, l.page])).toEqual([
      ["Kruiden", "covered", 4],
      ["Salmonella", "partly", null],
      ["Aflatoxine", "not_found", null],
    ]);
    expect(check.audit_date).toBeNull();
    expect(auditCounts(check)).toEqual({ covered: 1, partly: 1, not_found: 1 });
  });

  it("finds nothing in another document", () => {
    const check = cleanAuditCheck(
      { matches: false, complete: true, lines: [{ id: "G1", status: "covered", quote: "x" }] },
      subjects,
    );
    expect(check.complete).toBe(false);
    expect(auditCounts(check).not_found).toBe(3);
  });

  it("runs again only when raw materials or hazards changed", () => {
    expect(sameSubjects([...subjects].reverse(), subjects)).toBe(true);
    expect(sameSubjects(subjects, auditSubjects({ productgroepen: ["g1", "g2"] }, groups, register))).toBe(
      false,
    );
  });
});
