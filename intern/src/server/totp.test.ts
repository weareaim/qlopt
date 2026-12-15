import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, codeAt, verifyCode } from "./totp";

// RFC 6238 bijlage B: sleutel "12345678901234567890", 8 cijfers; de laatste 6 cijfers zijn onze code.
const SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("totp", () => {
  it("base32 heen en terug", () => {
    expect(base32Decode(SECRET).toString()).toBe("12345678901234567890");
  });
  it("klopt met de testvectoren van RFC 6238", () => {
    expect(codeAt(SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(codeAt(SECRET, Math.floor(1111111109 / 30))).toBe("081804");
    expect(codeAt(SECRET, Math.floor(1234567890 / 30))).toBe("005924");
  });
  it("accepteert één stap speling en weigert hergebruik", () => {
    const ms = 1234567890_000;
    const step = Math.floor(1234567890 / 30);
    expect(verifyCode(SECRET, "005924", null, ms)).toBe(step);
    expect(verifyCode(SECRET, "005924", null, ms + 30_000)).toBe(step);
    expect(verifyCode(SECRET, "005924", null, ms + 61_000)).toBeNull();
    expect(verifyCode(SECRET, "005924", step, ms)).toBeNull();
    expect(verifyCode(SECRET, "12345", null, ms)).toBeNull();
  });
});
