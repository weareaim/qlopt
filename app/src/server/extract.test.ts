import { describe, expect, it } from "vitest";
import { complete, ExtractError } from "./extract";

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
