import { describe, expect, it } from "vitest";
import { chainCertificateFrom, complete, ExtractError, structuredFrom } from "./extract";

describe("the AI's answer", () => {
  it("is refused when it was cut off, so a partial list never looks complete", () => {
    const reply = { stop_reason: "max_tokens", content: [{ type: "tool_use", input: { lines: [{}] } }] };
    expect(() => complete(reply)).toThrow(ExtractError);
  });

  it("passes when it is complete", () => {
    const reply = { stop_reason: "tool_use", content: [{ type: "tool_use", input: {} }] };
    expect(complete(reply)).toBe(reply);
  });
});

describe("a chain assurance certificate", () => {
  const reply = (x: object, stop_reason = "end_turn") => ({
    stop_reason,
    content: [{ type: "thinking" }, { type: "text", text: JSON.stringify(x) }],
  });
  const full = {
    matches: true,
    reason: "Riskplaza certificate",
    system: "Riskplaza",
    holder: "Kruiden BV",
    scope: "Inkoop en verkoop van kruiden",
    valid_until: "2027-06-30",
  };

  it("gives scope and expiry date", () => {
    expect(chainCertificateFrom(structuredFrom(reply(full)))).toEqual(full);
  });
  it("leaves a date that does not exist empty", () => {
    for (const valid_until of ["2027-02-30", "30-06-2027", "onbekend", null])
      expect(chainCertificateFrom(structuredFrom(reply({ ...full, valid_until }))).valid_until).toBeNull();
  });
  it("takes nothing from another document", () => {
    const r = chainCertificateFrom(structuredFrom(reply({ ...full, matches: false })));
    expect([r.system, r.scope, r.valid_until]).toEqual([null, null, null]);
  });
  it("refuses an answer that was cut off, declined or is not JSON", () => {
    for (const stop of ["max_tokens", "refusal", "schema_enforcement_failed"])
      expect(() => structuredFrom(reply(full, stop))).toThrow(ExtractError);
    expect(() => structuredFrom({ stop_reason: "end_turn", content: [{ type: "text", text: "{" }] })).toThrow(
      ExtractError,
    );
  });
});
