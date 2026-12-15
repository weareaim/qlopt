import { describe, expect, it } from "vitest";
import { normalizeItems, parseByRules } from "./task-import";

const ctx = {
  today: "2026-12-15", // dinsdag
  me: "u-md",
  users: [
    { id: "u-md", initials: "MD", name: "Michiel" },
    { id: "u-mv", initials: "MV", name: "Maarten" },
    { id: "u-jp", initials: "JP", name: "Jan" },
  ],
  companies: [{ id: "c-elburg", name: "Slagerij Elburg" }],
};

describe("parseByRules", () => {
  it("haalt datum, persoon, prioriteit en tijd uit elke regel", () => {
    const items = parseByRules(
      [
        "- Offerte Slagerij Elburg nabellen vr MV",
        "* ISO 27001 beleid 17-12 hoog 2 uur",
        "",
        "1. Website teksten nalopen morgen pool 30 min",
        "[ ] Notulen sturen 5 jan @JP",
        "Factuur controleren",
      ].join("\n"),
      ctx,
    );
    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({
      title: "Offerte Slagerij Elburg nabellen",
      company_id: "c-elburg",
      assignee_id: "u-mv",
      deadline: "2026-12-18",
      priority: "normaal",
    });
    expect(items[1]).toMatchObject({ title: "ISO 27001 beleid", deadline: "2026-12-17", priority: "hoog", estimate_minutes: 120 });
    expect(items[2]).toMatchObject({ title: "Website teksten nalopen", deadline: "2026-12-16", assignee_id: null, estimate_minutes: 30 });
    expect(items[3]).toMatchObject({ title: "Notulen sturen", deadline: "2027-01-05", assignee_id: "u-jp" });
    expect(items[4]).toMatchObject({ title: "Factuur controleren", deadline: null, assignee_id: "u-md", company_id: null });
  });
  it("datum zonder jaar die voorbij is valt volgend jaar; vandaag telt als weekdag mee", () => {
    expect(parseByRules("Jaarplan 3-1", ctx)[0].deadline).toBe("2027-01-03");
    expect(parseByRules("Bellen di", ctx)[0].deadline).toBe("2026-12-15");
  });
});

describe("normalizeItems", () => {
  it("koppelt namen aan ids en weigert onzin", () => {
    const items = normalizeItems(
      [
        { title: " Bellen ", company: "slagerij elburg", assignee: "jp", deadline: "2026-12-20", priority: "hoog", estimate_minutes: 15 },
        { title: "Iets", company: "Onbekend BV", assignee: "XX", deadline: "20-12", priority: "spoed", estimate_minutes: -5 },
        { title: "" },
        { title: "Pool", assignee: "POOL", deadline: "2020-01-01" },
      ],
      ctx,
    );
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      title: "Bellen",
      company_id: "c-elburg",
      assignee_id: "u-jp",
      deadline: "2026-12-20",
      planned_on: null,
      priority: "hoog",
      estimate_minutes: 15,
    });
    expect(items[1]).toMatchObject({ company_id: null, assignee_id: "u-md", deadline: null, priority: "normaal", estimate_minutes: null });
    expect(items[2]).toMatchObject({ assignee_id: null, deadline: null });
  });
});
