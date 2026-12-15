import { describe, expect, it } from "vitest";
import { htmlText, normaliseSite, privateAddress } from "./website";

describe("reading a website safely", () => {
  it("refuses internal addresses and odd URLs", () => {
    for (const ip of [
      "10.0.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.20.1.1",
      "192.168.1.1",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(privateAddress(ip)).toBe(true);
    expect(privateAddress("8.8.8.8")).toBe(false);
    expect(normaliseSite("www.bedrijf.nl")?.toString()).toBe("https://www.bedrijf.nl/");
    expect(normaliseSite("http://localhost:3000")).toBeNull();
    expect(normaliseSite("https://169.254.169.254/latest")).toBeNull();
    expect(normaliseSite("https://user:pw@bedrijf.nl")).toBeNull();
    expect(normaliseSite("https://bedrijf.nl:8080")).toBeNull();
    expect(normaliseSite("ftp://bedrijf.nl")).toBeNull();
    expect(normaliseSite("intranet")).toBeNull();
  });
  it("keeps the text and mail addresses of a page", () => {
    expect(htmlText('<p>Hof BV</p><script>x()</script><a href="mailto:info@hof.nl">Mail</a>')).toBe(
      "Hof BV\ninfo@hof.nl Mail",
    );
  });
});

it("refuses a name that resolves to an internal address at connect time", async () => {
  const { safeLookup } = await import("./website");
  const err = await new Promise<NodeJS.ErrnoException | null>((r) =>
    safeLookup("localhost", {}, (e) => r(e)),
  );
  expect(err?.code).toBe("EACCES");
});
