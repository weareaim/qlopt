import { describe, expect, it } from "vitest";
import { evaluateParameter, parseLabValue } from "./lab";
import { planAgentRun } from "./engine";
import type { Snapshot } from "./rules";
import { buildSeed } from "@/data/seed";
import type { Finding } from "@/domain/types";

function snapshotFromSeed(): { snap: Snapshot; seed: ReturnType<typeof buildSeed> } {
  const seed = buildSeed();
  const snap: Snapshot = {
    today: new Date().toISOString().slice(0, 10),
    lab_results: seed.lab_results,
    limit_sets: seed.limit_sets,
    control_points: seed.control_points,
    measurements: seed.measurements,
    equipment: seed.equipment,
    suppliers: seed.suppliers,
    deliveries: seed.deliveries,
    actions: seed.actions,
    complaints: seed.complaints,
    holds: seed.holds,
    documents: seed.documents,
    document_versions: seed.document_versions,
    tasks: seed.tasks,
    people: seed.people,
    machine_validations: seed.machine_validations,
    supplier_documents: seed.supplier_documents,
    supplier_document_types: seed.supplier_document_types,
    supplier_articles: seed.supplier_articles,
  };
  return { snap, seed };
}

describe("lab value parsing", () => {
  it("reads the usual lab notations", () => {
    expect(parseLabValue("<10")).toEqual({ kind: "number", value: 10, qualifier: "<" });
    expect(parseLabValue("4.2x10^3")).toEqual({ kind: "number", value: 4200, qualifier: "=" });
    expect(parseLabValue("1,5 x 10^4")).toEqual({ kind: "number", value: 15000, qualifier: "=" });
    expect(parseLabValue("1.2E3")).toEqual({ kind: "number", value: 1200, qualifier: "=" });
    expect(parseLabValue("12,000")).toEqual({ kind: "number", value: 12000, qualifier: "=" });
    expect(parseLabValue("not detected").kind).toBe("absent");
    expect(parseLabValue("Detected").kind).toBe("present");
    expect(parseLabValue("cloudy").kind).toBe("unknown");
  });

  it("evaluates with maximum and absence criteria", () => {
    const max = { parameter: "E", unit: "cfu/g", max: 100, min: null, absent: false };
    expect(evaluateParameter("<10", max)).toBe("pass");
    expect(evaluateParameter("100", max)).toBe("pass");
    expect(evaluateParameter("450", max)).toBe("fail");
    expect(evaluateParameter(">300", max)).toBe("fail");
    expect(evaluateParameter(">50", max)).toBe("unknown");
    const absent = { parameter: "L", unit: "in 25 g", max: null, min: null, absent: true };
    expect(evaluateParameter("not detected", absent)).toBe("pass");
    expect(evaluateParameter("detected", absent)).toBe("fail");
    expect(evaluateParameter("<1", absent)).toBe("pass");
  });
});

describe("agent planning on the demo company", () => {
  it("finds the expected issues with sources and evidence", () => {
    const { snap, seed } = snapshotFromSeed();
    const plan = planAgentRun(snap, seed.agent_rules, []);
    const keys = plan.newFindings.map((f) => f.rule_key);
    for (const k of [
      "lab_out_of_spec",
      "lab_trend",
      "ccp_deviation",
      "ccp_missing_records",
      "calibration_due",
      "supplier_certificates",
      "supplier_documents",
      "goods_in_supplier",
      "goods_in_certificate",
      "actions_overdue",
      "complaint_cluster",
      "holds_open",
      "document_review",
      "documents_awaiting_approval",
    ]) {
      expect(keys, k).toContain(k);
    }
    for (const f of plan.newFindings) {
      expect(f.candidate.evidence.length).toBeGreaterThan(0);
      expect(f.candidate.source_label).not.toBe("");
    }
    // Critical findings come first.
    expect(plan.newFindings[0].candidate.severity).toBe("critical");
  });

  it("flags the out-of-spec soup but not the compliant leek soup", () => {
    const { snap, seed } = snapshotFromSeed();
    const plan = planAgentRun(snap, seed.agent_rules, []);
    const lab = plan.newFindings.filter((f) => f.rule_key === "lab_out_of_spec");
    expect(lab).toHaveLength(1);
    expect(lab[0].candidate.title).toContain("Enterobacteriaceae");
    expect(lab[0].candidate.source_label).toMatch(/LAB-\d{4}-006/);
  });

  it("only acts where the autonomy level allows it", () => {
    const { snap, seed } = snapshotFromSeed();
    const plan = planAgentRun(snap, seed.agent_rules, []);
    for (const f of plan.newFindings) {
      if (f.autonomy !== "act") expect(f.effect).toBeNull();
    }
    const ccp = plan.newFindings.find((f) => f.rule_key === "ccp_deviation");
    expect(ccp?.effect?.kind).toBe("create_hold");
  });

  it("never raises the same finding twice and clears resolved conditions", () => {
    const { snap, seed } = snapshotFromSeed();
    const first = planAgentRun(snap, seed.agent_rules, []);
    const existing = first.newFindings.map(
      (f, i) =>
        ({
          id: `f${i}`,
          rule_key: f.rule_key,
          fingerprint: f.candidate.fingerprint,
          status: "open",
        }) as Finding,
    );
    const second = planAgentRun(snap, seed.agent_rules, existing);
    expect(second.newFindings).toHaveLength(0);
    expect(second.cleared).toHaveLength(0);

    // Confirming "out of spec" alone does not clear it: the batch is not on hold yet.
    const evaluated = {
      ...snap,
      lab_results: snap.lab_results.map((r) => ({ ...r, status: "out_of_spec" as const })),
    };
    const third = planAgentRun(evaluated, seed.agent_rules, existing);
    expect(third.cleared.map((f) => f.rule_key)).not.toContain("lab_out_of_spec");

    // Once the batch is on hold, the finding clears.
    const lab6 = snap.lab_results.find((r) => r.batch === "B-1029-01")!;
    const withHold = {
      ...evaluated,
      holds: [
        ...snap.holds,
        { ...snap.holds[0], id: "h-new", batch: lab6.batch!, source_id: lab6.id, status: "on_hold" as const },
      ],
    };
    const fourth = planAgentRun(withHold, seed.agent_rules, existing);
    expect(fourth.cleared.map((f) => f.rule_key)).toContain("lab_out_of_spec");
  });

  it("does not place a second hold on a batch that is already held", () => {
    const { snap, seed } = snapshotFromSeed();
    const deviation = snap.measurements.find((m) => m.value === 8.4)!;
    const held = {
      ...snap,
      holds: [
        ...snap.holds,
        { ...snap.holds[0], id: "h-ccp", batch: deviation.batch, status: "on_hold" as const },
      ],
    };
    const plan = planAgentRun(held, seed.agent_rules, []);
    expect(plan.newFindings.some((f) => f.rule_key === "ccp_deviation")).toBe(false);
  });

  it("respects disabled rules", () => {
    const { snap, seed } = snapshotFromSeed();
    const settings = seed.agent_rules.map((r) => ({ ...r, enabled: r.rule_key !== "lab_trend" }));
    const plan = planAgentRun(snap, settings, []);
    expect(plan.newFindings.some((f) => f.rule_key === "lab_trend")).toBe(false);
  });
});
