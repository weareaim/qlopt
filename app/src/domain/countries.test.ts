import { describe, expect, it } from "vitest";
import { COUNTRIES, countryCode, countryLabel, countryOptions, normalizeCountry } from "./countries";
import { emailSuggestion, isEmail, normalizeEmail } from "./email";
import { invalidValue, missingFields, fitProposal } from "./forms/engine";
import { COMPANY_FORM } from "./forms/standard";

describe("countries", () => {
  it("recognises names in Dutch and English, codes and common aliases", () => {
    for (const t of ["Nederland", "Netherlands", "NL", "nl", "Holland", "the Netherlands", " nederland "])
      expect(countryCode(t)).toBe("NL");
    expect(countryCode("Deutschland")).toBe("DE");
    expect(countryCode("Duitsland")).toBe("DE");
    expect(countryCode("België")).toBe("BE");
    expect(countryCode("Belgie")).toBe("BE");
    expect(countryCode("UK")).toBe("GB");
    expect(countryCode("USA")).toBe("US");
    expect(countryCode("Atlantis")).toBeNull();
  });

  it("stores the Dutch name and keeps unknown text as typed", () => {
    expect(normalizeCountry("Germany")).toBe("Duitsland");
    expect(normalizeCountry("  ")).toBeNull();
    expect(normalizeCountry("Noord-Holland region")).toBe("Noord-Holland region");
  });

  it("shows a stored country in the reader's language", () => {
    expect(countryLabel("Duitsland", "en")).toBe("Germany");
    expect(countryLabel("Germany", "nl")).toBe("Duitsland");
    expect(countryLabel("Somewhere", "en")).toBe("Somewhere");
  });

  it("lists common countries first and every country once", () => {
    const { common, all } = countryOptions("en");
    expect(common[0].label).toBe("Netherlands");
    expect(new Set(all.map((o) => o.value)).size).toBe(COUNTRIES.length);
    expect(COUNTRIES.length).toBeGreaterThan(200);
  });
});

describe("email", () => {
  it("accepts ordinary addresses and refuses typos that bounce", () => {
    expect(isEmail("Jan.Posthumus@Example.nl ")).toBe(true);
    expect(isEmail("kwaliteit+leverancier@sub.domein.co.uk")).toBe(true);
    for (const bad of ["jan", "jan@", "jan@bedrijf", "jan @bedrijf.nl", "jan@bedrijf.n", "a@b.c", "x@y..nl"])
      expect(isEmail(bad)).toBe(false);
    expect(normalizeEmail("  Jan@Bedrijf.NL ")).toBe("jan@bedrijf.nl");
  });

  it("suggests the intended domain", () => {
    expect(emailSuggestion("jan@gmial.com")).toBe("jan@gmail.com");
    expect(emailSuggestion("jan@bedrijf.con")).toBe("jan@bedrijf.com");
    expect(emailSuggestion("jan@bedrijf.nl")).toBeNull();
  });
});

describe("checked answers in online forms", () => {
  it("an email answer must be an address, also when submitted", () => {
    const f = { type: "email" as const, key: "email", label: "E-mailadres" };
    expect(invalidValue(f, "jan@bedrijf")).toBe("geen geldig e-mailadres");
    expect(invalidValue(f, "jan@bedrijf.nl")).toBeNull();
    const d = {
      bezoekadres: "Straat 1",
      postcode_plaats: "1234 AB Nijmegen",
      land: "Nederland",
      telefoon: "024",
      email: "info@bedrijf",
      qa_naam: "Jan",
      qa_email: "jan@bedrijf.nl",
      qa_telefoon: "06",
      calamiteit_gelijk: "Ja",
    };
    expect(missingFields(COMPANY_FORM, d).map((m) => m.label)).toEqual([
      "Algemeen e-mailadres (geen geldig e-mailadres)",
    ]);
    expect(missingFields(COMPANY_FORM, { ...d, email: "info@bedrijf.nl" })).toEqual([]);
  });

  it("the company country is a country field", () => {
    const land = COMPANY_FORM.steps[0].fields.find((f) => f.key === "land");
    expect(land?.type).toBe("country");
  });

  it("AI proposals for email and country must fit", () => {
    expect(fitProposal({ key: "e", label: "E", type: "email" }, "Info@Bedrijf.NL")).toBe("info@bedrijf.nl");
    expect(fitProposal({ key: "e", label: "E", type: "email" }, "info at bedrijf")).toBeNull();
    expect(fitProposal({ key: "l", label: "L", type: "country" }, "Germany")).toBe("Duitsland");
    expect(fitProposal({ key: "l", label: "L", type: "country" }, "Mars")).toBeNull();
  });
});
