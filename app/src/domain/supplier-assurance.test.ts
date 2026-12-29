import { describe, expect, it } from "vitest";
import { auditValidityYears, groupStatus, parseProductType, strictestType } from "./supplier-assurance";

const link = {
  product_group_id: "g1",
  product_type: null,
  audit_on: "2026-01-10",
  audit_result: "approved" as const,
  audit_includes_analyses: true,
  analysis_frequency: null,
};
const art = (
  product_type: "trade" | "private_label" | "processing" | null,
  listeria_outcome: "study_ok" | null = null,
) => ({
  product_group_id: "g1",
  product_type,
  category: null,
  discontinued: false,
  listeria_outcome,
});

describe("supplier assurance per product group", () => {
  it("reads codes and takes the strictest type", () => {
    expect(parseProductType("PL")).toBe("private_label");
    expect(parseProductType("Bewerking")).toBe("processing");
    expect(parseProductType("x")).toBeNull();
    expect(strictestType(["trade", "processing"])).toBe("processing");
  });

  it("needs an audit, and the audit expires", () => {
    expect(groupStatus({ ...link, audit_on: null }, [], 3, "2026-12-14").state).toBe("new");
    expect(groupStatus({ ...link, audit_result: "rejected" }, [], 3, "2026-12-14").ok).toBe(false);
    expect(groupStatus(link, [art("trade")], 3, "2029-01-11").state).toBe("expired");
    expect(groupStatus(link, [art("trade")], 3, "2026-12-14")).toMatchObject({
      state: "approved",
      ok: true,
      approvedUntil: "2029-01-10",
    });
    expect(groupStatus(link, [art("trade")], 3, "2028-11-01").expiresSoon).toBe(true);
  });

  it("private label needs a frequency and a Listeria outcome per article", () => {
    const s = groupStatus(link, [art("private_label"), art("private_label", "study_ok")], 3, "2026-12-14");
    expect(s).toMatchObject({ type: "private_label", state: "in_progress", ok: false, listeriaOpen: 1 });
    expect(s.todo).toHaveLength(2);
    expect(
      groupStatus(
        { ...link, analysis_frequency: "quarterly" },
        [art("private_label", "study_ok")],
        3,
        "2026-12-14",
      ).ok,
    ).toBe(true);
  });

  it("asks no Listeria outcome for packaging and for articles that are not ready-to-eat", () => {
    const articles = [
      { ...art("processing"), ready_to_eat: false },
      { ...art("processing"), category: "packaging" as const },
    ];
    const decided = { ...link, analysis_frequency: "quarterly" as const };
    expect(groupStatus(decided, articles, 3, "2026-12-14")).toMatchObject({ ok: true, listeriaOpen: 0 });
    // Not known yet: still open.
    expect(groupStatus(decided, [...articles, art("processing")], 3, "2026-12-14")).toMatchObject({
      ok: false,
      listeriaOpen: 1,
    });
  });

  it("takes the audit validity from the decided position", () => {
    expect(auditValidityYears([{ key: "audit_validity", status: "decided", value: "2 jaar" }])).toBe(2);
    expect(auditValidityYears([{ key: "audit_validity", status: "open", value: "2" }])).toBe(3);
  });
});

describe("delivery rows", () => {
  it("combines the supplier verdict with the group status", async () => {
    const { deliveryRows, toCsv } = await import("./supplier-assurance");
    const rows = deliveryRows(
      [
        { id: "s1", name: "A", external_ref: "100", verdict: { ok: true, reasons: [] } },
        { id: "s2", name: "B", verdict: { ok: false, reasons: ["Supplier is blocked"] } },
      ],
      [{ ...link, id: "l1", supplier_id: "s1", frequency_rationale: null } as never],
      [{ id: "g1", code: "G1", name: "Kaas" }],
      [{ ...art("trade"), supplier_id: "s1" } as never],
      3,
      "2026-12-14",
    );
    expect(rows.map((r) => [r.supplier_name, r.product_group_code, r.may_deliver])).toEqual([
      ["A", "G1", true],
      ["B", null, false],
    ]);
    expect(toCsv(["a", "b"], [["x;y", true]])).toBe('﻿a;b\r\n"x;y";ja\r\n');
  });
});
