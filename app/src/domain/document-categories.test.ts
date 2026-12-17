import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_CATEGORIES, nextDocumentCode } from "./document-categories";
import { HANDBOOK_DOCUMENTS } from "./templates/handbook";
import { MAX_FILE_BYTES } from "@/data/repo";

const BLUEPRINT = path.resolve(__dirname, "../../blueprint/handbook");

describe("handbook chapters", () => {
  it("are the 11 chapters of the example handbook, in order", () => {
    expect(DEFAULT_CATEGORIES.map((c) => `${c.number} ${c.prefix}`)).toEqual([
      "1 IN",
      "2 OL",
      "3 AD",
      "4 PO",
      "5 BV",
      "6 RB",
      "7 PP",
      "8 BO",
      "9 IV",
      "10 VW",
      "11 MV",
    ]);
  });

  it("match the chapters in the migration", () => {
    const sql = fs.readFileSync(
      path.resolve(__dirname, "../../db/migrations/0024_handbook_chapters.sql"),
      "utf8",
    );
    for (const c of DEFAULT_CATEGORIES)
      expect(sql).toContain(`(${c.number}, '${c.prefix}', '${c.name}', '${c.description}', '${c.icon}')`);
  });
});

describe("nextDocumentCode", () => {
  it("writes codes as in the handbook", () => {
    expect(nextDocumentCode("IN", [])).toBe("IN01");
    expect(nextDocumentCode("IN", ["IN01", "IN04.01", "IN05"])).toBe("IN06");
  });
  it("counts appendices and forms as their main document", () => {
    expect(nextDocumentCode("OL", ["OL07-FO01", "OL08-BL01"])).toBe("OL09");
  });
  it("counts codes from before the handbook", () => {
    expect(nextDocumentCode("BV", ["BV-03"])).toBe("BV04");
  });
});

describe("handbook documents", () => {
  it("have unique codes that start with their chapter's code", () => {
    const codes = HANDBOOK_DOCUMENTS.map((d) => d.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const d of HANDBOOK_DOCUMENTS) {
      const chapter = DEFAULT_CATEGORIES.find((c) => c.number === d.chapter);
      expect(chapter, d.code).toBeDefined();
      expect(d.code.startsWith(chapter!.prefix), d.code).toBe(true);
    }
  });

  it("fill every chapter", () => {
    for (const c of DEFAULT_CATEGORIES)
      expect(
        HANDBOOK_DOCUMENTS.some((d) => d.chapter === c.number),
        c.prefix,
      ).toBe(true);
  });

  it("have their file in the blueprint, with the listed size and within the upload limit", () => {
    for (const d of HANDBOOK_DOCUMENTS) {
      const file = path.join(BLUEPRINT, d.file);
      expect(fs.existsSync(file), d.file).toBe(true);
      expect(fs.statSync(file).size, d.file).toBe(d.size);
      expect(d.size).toBeLessThanOrEqual(MAX_FILE_BYTES);
    }
  });
});
