import { describe, expect, it } from "vitest";
import {
  buildToolSchema,
  canAutoSave,
  cleanValues,
  missingRequired,
  type DocumentProfile,
  type ExtractField,
} from "./ai-extract";

const fields: ExtractField[] = [
  {
    name: "supplier_id",
    label: "Supplier",
    type: "select",
    required: true,
    options: [{ value: "s1", label: "Eierhandel" }],
  },
  { name: "batch", label: "Batch", type: "text", required: true },
  { name: "received_on", label: "Received on", type: "date", required: true },
  { name: "temperature", label: "Temperature", type: "number" },
  { name: "certificate_received", label: "CoA received", type: "switch" },
  { name: "status", label: "Status", type: "select", options: [{ value: "accepted", label: "Accepted" }] },
];
const profile: DocumentProfile = { entity: "a delivery", accepts: ["delivery note"], neverFill: ["status"] };

describe("reading documents with AI", () => {
  it("never asks for or keeps fields the AI may not fill", () => {
    const schema = buildToolSchema(fields, profile) as { properties: { fields: { required: string[] } } };
    expect(schema.properties.fields.required).not.toContain("status");
    const out = cleanValues({ status: { value: "accepted", confidence: "high" } }, fields, profile);
    expect(out.status).toBeUndefined();
  });

  it("keeps only values that fit their field", () => {
    const out = cleanValues(
      {
        supplier_id: { value: "unknown-supplier", confidence: "high" },
        batch: { value: "  L2026-118 ", confidence: "high", source: "top right" },
        received_on: { value: "10-12-2026", confidence: "high" },
        temperature: { value: "4,5", confidence: "medium" },
        certificate_received: { value: "yes", confidence: "high" },
      },
      fields,
      profile,
    );
    expect(out.supplier_id).toBeUndefined(); // not one of the options
    expect(out.batch).toEqual({ value: "L2026-118", confidence: "high", source: "top right" });
    expect(out.received_on).toBeUndefined(); // not YYYY-MM-DD
    expect(out.temperature).toEqual({ value: 4.5, confidence: "medium" });
    expect(out.certificate_received).toBeUndefined(); // not a boolean
  });

  it("names the required fields still empty", () => {
    expect(missingRequired(fields, { supplier_id: "s1", batch: " " }).map((f) => f.name)).toEqual([
      "batch",
      "received_on",
    ]);
  });

  it("saves at once only when everything is read with certainty", () => {
    const full = { supplier_id: "s1", batch: "B1", received_on: "2026-12-10" };
    const high = {
      supplier_id: { value: "s1", confidence: "high" as const },
      batch: { value: "B1", confidence: "high" as const },
      received_on: { value: "2026-12-10", confidence: "high" as const },
    };
    expect(canAutoSave({ matches: true, values: high }, fields, full, profile)).toBe(true);
    expect(canAutoSave({ matches: false, values: high }, fields, full, profile)).toBe(false);
    expect(
      canAutoSave(
        { matches: true, values: { ...high, batch: { value: "B1", confidence: "medium" } } },
        fields,
        full,
        profile,
      ),
    ).toBe(false);
    expect(canAutoSave({ matches: true, values: high }, fields, { ...full, batch: null }, profile)).toBe(
      false,
    );
    expect(canAutoSave({ matches: true, values: high }, fields, full, { ...profile, autoSave: false })).toBe(
      false,
    );
  });
});
