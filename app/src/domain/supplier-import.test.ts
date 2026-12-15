import { describe, expect, it } from "vitest";
import { guessMapping, parseCsv, planImport, supplierKey } from "./supplier-import";
import type { ProductGroup, Supplier, SupplierArticle } from "./types";

const base = { organization_id: "o", created_at: "", updated_at: "" };
const sup = (id: string, name: string, external_ref: string | null = null) =>
  ({
    ...base,
    id,
    name,
    external_ref,
    supplier_type: null,
    contact_email: null,
    country: null,
  }) as unknown as Supplier;
const group = (id: string, code: string, name: string) =>
  ({
    ...base,
    id,
    code,
    name,
    description: null,
    external_ref: null,
    archived_at: null,
    archived_by: null,
  }) as ProductGroup;

describe("supplier import", () => {
  it("recognises Dutch and English column names", () => {
    expect(
      guessMapping([
        "Leveranciersnummer",
        "Leverancier",
        "Artikelnummer",
        "Omschrijving",
        "Productgroep",
        "THT",
        "pH",
        "aw",
      ]),
    ).toEqual({
      supplier_ref: 0,
      supplier_name: 1,
      article_number: 2,
      article_name: 3,
      product_group: 4,
      shelf_life_days: 5,
      ph: 6,
      aw: 7,
    });
    expect(guessMapping(["Vendor number", "Supplier name", "Item no", "Description"]).article_number).toBe(2);
  });

  it("reads CSV with semicolons and quotes", () => {
    expect(parseCsv('a;b\n"x;y";2\n')).toEqual([
      ["a", "b"],
      ["x;y", "2"],
    ]);
  });

  it("matches suppliers by number, then by name without legal form; plans new ones once", () => {
    const rows = [
      ["100", "Valle Verde B.V.", "A1", "Paste", "GR", "PL", "5", "4,2", ""],
      ["", "Valle Verde", "A2", "Dice", "GR", "handel", "", "", ""],
      ["300", "Nieuw BV", "A3", "Pepper", "KR", "", "", "", ""],
      ["301", "Nieuw BV", "A4", "Salt", "XX", "", "", "", ""],
    ];
    const plan = planImport(
      rows,
      {
        supplier_ref: 0,
        supplier_name: 1,
        article_number: 2,
        article_name: 3,
        product_group: 4,
        product_type: 5,
        shelf_life_days: 6,
        ph: 7,
      },
      {
        suppliers: [sup("s1", "Valle Verde Tomatoes"), sup("s2", "Valle Verde BV", "999")],
        articles: [] as SupplierArticle[],
        groups: [group("g1", "GR", "Groente"), group("g2", "KR", "Kruiden")],
        types: [],
        links: [],
      },
    );
    expect(supplierKey("Valle Verde B.V.")).toBe("valle verde");
    // "100" is unknown as number, but both rows match s2 (Valle Verde BV) by name without legal form.
    const valle = plan.suppliers.filter((s) => s.name.startsWith("Valle"));
    expect(valle.map((s) => s.ref)).toEqual(["s2"]);
    expect(plan.articles.filter((a) => a.supplierRef === "s2")).toHaveLength(2);
    expect(plan.articles.find((a) => a.article_number === "A1")?.ph).toBe(4.2);
    expect(plan.articles.find((a) => a.article_number === "A1")?.product_type).toBe("private_label");
    expect(plan.errors).toEqual([{ row: 5, message: "Unknown product group", detail: "XX" }]);
    expect(plan.suppliers.filter((s) => s.isNew).map((s) => s.external_ref)).toEqual(["300", "301"]);
  });
});

describe("colour rules", async () => {
  const { categoryFromColour, isRed } = await import("./supplier-import");
  it("guesses a category from the fill and spots red text", () => {
    expect(categoryFromColour("9BC2E6")).toBe("chilled");
    expect(categoryFromColour("A9D08E")).toBe("packaging");
    expect(categoryFromColour("F4B084")).toBe("ambient");
    expect(categoryFromColour("FFFFFF")).toBe("cleaning");
    expect(categoryFromColour("808080")).toBeNull();
    expect(isRed("FF0000")).toBe(true);
    expect(isRed("000000")).toBe(false);
  });
});

describe("column names", async () => {
  const { guessMapping } = await import("./supplier-import");
  it("reads Jan's ERP names and his Excel list", () => {
    const m = guessMapping([
      "leverancier_nummer",
      "leverancier_naam",
      "artikelnummer",
      "artikelomschrijving",
      "productgroep_code",
      "type",
      "tht_dagen",
      "ph",
      "aw",
    ]);
    expect(m).toMatchObject({
      supplier_ref: 0,
      supplier_name: 1,
      article_number: 2,
      article_name: 3,
      product_group: 4,
      product_type: 5,
      shelf_life_days: 6,
      ph: 7,
      aw: 8,
    });
    expect(guessMapping(["Artnr EF", "Vervallen", "PRD/LEV", "PRODUCT"])).toMatchObject({
      article_number: 0,
      discontinued: 1,
      supplier_name: 2,
      article_name: 3,
    });
  });
});
