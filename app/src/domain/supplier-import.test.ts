import { describe, expect, it } from "vitest";
import { applyImportPlan, guessMapping, parseCsv, planImport, supplierKey } from "./supplier-import";
import type { ProductGroup, Supplier, SupplierArticle, SupplierType } from "./types";

const base = { organization_id: "o", created_at: "", updated_at: "" };
const sup = (id: string, name: string, external_ref: string | null = null) =>
  ({
    ...base,
    id,
    name,
    external_ref,
    supplier_types: [],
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

describe("import of suppliers with several types", () => {
  const types = [
    { key: "raw_material", name: "Raw materials", kind: "goods" },
    { key: "service_it", name: "Service: IT, software and automation", kind: "service" },
    { key: "packaging_other", name: "Other packaging", kind: "goods" },
  ] as SupplierType[];
  const plan = (rows: string[][], suppliers: Supplier[] = []) =>
    planImport(
      rows,
      { supplier_name: 0, supplier_type: 1, article_number: 2 },
      { suppliers, articles: [], groups: [], types, links: [] },
    );
  it("collects the types of all rows and gives each article its own", async () => {
    const p = plan([
      ["Mix BV", "Raw materials", "A1"],
      ["Mix BV", "Other packaging", "A2"],
      ["Mix BV", "Raw materials; Service: IT, software and automation", "A3"],
    ]);
    expect(p.suppliers[0].supplier_types).toEqual(["raw_material", "packaging_other", "service_it"]);
    expect(p.articles.map((a) => a.supplier_type)).toEqual(["raw_material", "packaging_other", null]);
    const written: Record<string, unknown>[] = [];
    await applyImportPlan(p, types, {
      insert: async (_t, row) => (written.push(row), { id: "x" }),
      update: async () => undefined,
    });
    expect(written[0]).toMatchObject({ kind: "Raw material", supplier_types: p.suppliers[0].supplier_types });
  });
  it("fills the types of an existing supplier only when it has none", () => {
    const row = [["Mix BV", "Other packaging", "A1"]];
    expect(plan(row, [sup("s1", "Mix")]).suppliers[0].fill.supplier_types).toEqual(["packaging_other"]);
    const typed = plan(row, [{ ...sup("s1", "Mix"), supplier_types: ["raw_material"] }]);
    expect(typed.suppliers[0].fill).toEqual({});
    expect(typed.articles[0].supplier_type).toBeNull();
  });
  it("reports an unknown type", () => {
    expect(plan([["Mix BV", "Raw materials; Nope", ""]]).errors[0].message).toBe("Unknown supplier type");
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
