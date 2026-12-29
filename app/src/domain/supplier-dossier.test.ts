import { describe, expect, it } from "vitest";
import {
  articleTypeOf,
  buildDossier,
  docState,
  keepArticleType,
  mayDeliver,
  stopsDelivery,
  typesFor,
  validOn,
} from "./supplier-dossier";
import { studyArticles } from "./listeria";
import { DOCUMENT_TYPES } from "./templates/suppliers";
import type { SupplierArticle, SupplierDocument, SupplierDocumentType } from "./types";

const base = { organization_id: "o", created_at: "", updated_at: "" };
const TODAY = "2026-12-13";
const types: SupplierDocumentType[] = DOCUMENT_TYPES.map((d, i) => ({
  ...base,
  id: `t${i}`,
  key: d.key,
  name: d.name,
  scope: d.scope,
  supplier_types: d.supplier_types,
  validity_months: d.validity_months,
  required: d.required ?? true,
  alt_group: d.alt_group ?? null,
  required_when: d.required_when ?? null,
  form: d.form ?? null,
  section: d.section ?? null,
  is_certificate: d.is_certificate ?? false,
  active: true,
  description: null,
  sort: d.sort,
}));
let n = 0;
const doc = (
  type_key: string,
  status: SupplierDocument["status"],
  valid_until: string | null,
  extra: Partial<SupplierDocument> = {},
): SupplierDocument => ({
  ...base,
  id: `d${++n}`,
  supplier_id: "s1",
  article_id: null,
  type_key,
  version: 1,
  file_path: null,
  file_name: null,
  mime_type: null,
  size: null,
  scheme: null,
  issuer: null,
  valid_until,
  status,
  note: null,
  review_note: null,
  reviewed_by: null,
  reviewed_at: null,
  uploaded_by: null,
  uploaded_via: "qa",
  form_data: null,
  ...extra,
});
const article: SupplierArticle = {
  ...base,
  id: "a1",
  supplier_id: "s1",
  article_number: "10021",
  name: "Tomato paste",
  product_group_id: null,
  product_type: null,
  category: null,
  discontinued: false,
  ean: null,
  packaging_level: null,
  shelf_life_days: null,
  ph: null,
  aw: null,
};
const supplier = {
  id: "s1",
  supplier_types: ["raw_material"],
  status: "approved" as const,
  inactive: false,
  exception_reason: null,
};

describe("state of one document", () => {
  it("missing, valid, expiring, expired", () => {
    expect(docState([], TODAY).state).toBe("missing");
    expect(docState([doc("x", "approved", "2028-01-01")], TODAY).state).toBe("valid");
    expect(docState([doc("x", "approved", "2027-02-01")], TODAY).state).toBe("expiring");
    expect(docState([doc("x", "approved", "2026-12-01")], TODAY).state).toBe("expired");
    expect(docState([doc("x", "approved", null)], TODAY).state).toBe("valid");
  });
  it("the newest version decides review and rejection", () => {
    expect(
      docState([doc("x", "approved", "2028-01-01"), doc("x", "submitted", null, { version: 2 })], TODAY),
    ).toEqual({
      state: "in_review",
      todo: false,
    });
    expect(
      docState([doc("x", "approved", "2028-01-01"), doc("x", "rejected", null, { version: 2 })], TODAY).state,
    ).toBe("rejected");
  });
  it("valid on a delivery date only when approved before and valid then", () => {
    const v = [doc("x", "approved", "2026-06-30", { reviewed_at: "2026-01-10T09:00:00Z" })];
    expect(validOn(v, "2026-03-01")).toBe(true);
    expect(validOn(v, "2026-07-01")).toBe(false);
    expect(validOn(v, "2026-01-01")).toBe(false);
  });
});

describe("dossier of a supplier", () => {
  it("asks the documents of its type", () => {
    const keys = typesFor(types, ["raw_material"]).map((t) => t.key);
    expect(keys).toContain("gfsi_certificate");
    expect(keys).toContain("product_specification");
    expect(keys).not.toContain("ppwr_doc");
  });
  it("one document of a 'one of' group covers the others and counts once", () => {
    const empty = buildDossier(supplier, types, [], [], TODAY);
    const assurance = empty.tasks.filter((t) => t.type.alt_group === "Food safety assurance");
    expect(assurance).toHaveLength(1);
    const covered = buildDossier(
      supplier,
      types,
      [],
      [doc("supplier_audit", "approved", "2028-01-01")],
      TODAY,
    );
    expect(covered.tasks.some((t) => t.type.alt_group === "Food safety assurance")).toBe(false);
    expect(covered.supplierSlots.find((s) => s.type.key === "gfsi_certificate")?.coveredBy).toBe(
      "Supplier audit (report)",
    );
  });
  it("optional documents are no task until something is uploaded", () => {
    const d = buildDossier(supplier, types, [], [], TODAY);
    expect(d.tasks.some((t) => t.type.key === "gfsi_audit_report")).toBe(false);
  });
  it("article documents per article that is still delivered", () => {
    const d = buildDossier(
      supplier,
      types,
      [article, { ...article, id: "a2", discontinued: true }],
      [],
      TODAY,
    );
    expect(d.articleSlots).toHaveLength(1);
    expect(d.articleSlots[0].slots.map((s) => s.type.key)).toEqual([
      "product_specification",
      "allergen_declaration",
    ]);
  });
});

describe("may deliver", () => {
  const complete = [
    doc("code_of_conduct", "approved", null),
    doc("supplier_specification", "approved", "2028-01-01"),
    doc("gfsi_certificate", "approved", "2027-01-31"),
  ];
  it("approved with a complete dossier; an expiring document does not stop deliveries", () => {
    expect(mayDeliver(supplier, buildDossier(supplier, types, [], complete, TODAY))).toEqual({
      ok: true,
      reasons: [],
    });
  });
  it("not with a missing document, blocked, or conditional without a reason", () => {
    const d = buildDossier(supplier, types, [], complete.slice(1), TODAY);
    expect(mayDeliver(supplier, d).ok).toBe(false);
    const full = buildDossier(supplier, types, [], complete, TODAY);
    expect(mayDeliver({ ...supplier, status: "blocked" }, full).ok).toBe(false);
    expect(mayDeliver({ ...supplier, status: "conditional" }, full).ok).toBe(false);
    expect(mayDeliver({ ...supplier, status: "conditional", exception_reason: "scarcity" }, full).ok).toBe(
      true,
    );
  });
});

describe("documents required by answers in the specification", () => {
  const assurance = (type: string, docs: SupplierDocument[]) =>
    buildDossier({ id: "s1", supplier_types: [type] }, types, [], docs, TODAY)
      .supplierSlots.filter((s) => s.type.alt_group === "Food safety assurance")
      .map((s) => s.type.key);
  const specWith = (form_data: SupplierDocument["form_data"]) =>
    doc("supplier_specification", "submitted", null, { form_data });

  it("the self-assessment is only shown when the specification says there is no GFSI certificate", () => {
    const none = specWith({ "normen.brc.gecertificeerd": "Nee", "normen.iso-9001.gecertificeerd": "Ja" });
    const brc = specWith({ "normen.brc.gecertificeerd": "Ja" });
    for (const type of ["raw_material", "auxiliary"]) {
      expect(assurance(type, [])).toEqual(["gfsi_certificate"]);
      expect(assurance(type, [brc])).toEqual(["gfsi_certificate"]);
      expect(assurance(type, [none])).toEqual(["gfsi_certificate", "self_assessment"]);
    }
    const covered = buildDossier(
      supplier,
      types,
      [],
      [none, doc("self_assessment", "approved", "2028-01-01")],
      TODAY,
    );
    expect(covered.tasks.some((t) => t.type.alt_group === "Food safety assurance")).toBe(false);
  });
  it("a self-assessment that was delivered stays in the dossier", () => {
    expect(assurance("raw_material", [doc("self_assessment", "approved", "2028-01-01")])).toContain(
      "self_assessment",
    );
  });
  it("a supplier audit is no longer asked for goods, only for outsourced production", () => {
    expect(assurance("raw_material", [])).not.toContain("supplier_audit");
    expect(assurance("raw_material", [doc("supplier_audit", "approved", "2026-01-01")])).not.toContain(
      "supplier_audit",
    );
    expect(assurance("service_production", [])).toContain("supplier_audit");
  });
  it("the GFSI audit report becomes required when the specification chooses it", () => {
    const sup = { id: "s1", supplier_types: ["raw_material"] };
    const before = buildDossier(sup, types, [], [], TODAY);
    expect(before.supplierSlots.find((x) => x.type.key === "gfsi_audit_report")?.required).toBe(false);
    const spec = doc("supplier_specification", "submitted", null, {
      form_data: {
        ib64_opties:
          "GFSI-certificaat met volledig auditrapport waaruit blijkt dat de relevante gevaren beheerst zijn",
      },
    });
    const after = buildDossier(sup, types, [], [spec], TODAY);
    const slot = after.supplierSlots.find((x) => x.type.key === "gfsi_audit_report")!;
    expect(slot.required).toBe(true);
    expect(slot.todo).toBe(true);
  });
});

describe("a supplier with several types", () => {
  const both = { ...supplier, supplier_types: ["raw_material", "packaging_contact"] };
  const film = {
    ...article,
    id: "a2",
    article_number: "20001",
    name: "Film",
    supplier_type: "packaging_contact",
  };
  const paste = { ...article, supplier_type: "raw_material" };
  const keysOf = (d: ReturnType<typeof buildDossier>, id: string) =>
    d.articleSlots.find((a) => a.article.id === id)!.slots.map((s) => s.type.key);

  it("asks the documents of all types together, each once", () => {
    const keys = buildDossier(both, types, [], [], TODAY).supplierSlots.map((s) => s.type.key);
    expect(keys.filter((k) => k === "code_of_conduct")).toHaveLength(1);
    expect(keys).toContain("supplier_specification");
  });
  it("asks PPWR only of the packaging article", () => {
    const d = buildDossier(both, types, [paste, film], [], TODAY);
    expect(keysOf(d, "a1")).toEqual(["product_specification", "allergen_declaration"]);
    expect(keysOf(d, "a2")).toContain("ppwr_doc");
    expect(keysOf(d, "a2")).not.toContain("allergen_declaration");
  });
  it("an article without a type blocks deliveries until the type is chosen", () => {
    const d = buildDossier(both, types, [article], [], TODAY);
    expect(d.articleSlots[0]).toMatchObject({ needsType: true, slots: [] });
    expect(mayDeliver(both, d).reasons).toContain("Articles without a supplier type");
  });
  it("the article's type follows when only one of the types has articles", () => {
    const s = { supplier_types: ["raw_material", "service_transport"] };
    expect(articleTypeOf(s, article, types)).toEqual({ type: "raw_material", needsType: false });
    // A type the supplier no longer has does not count.
    expect(articleTypeOf({ supplier_types: ["trade"] }, film, types).type).toBe("trade");
  });
  it("a transport agreement does not replace the GFSI certificate for raw materials", () => {
    const s = { ...supplier, supplier_types: ["raw_material", "service_transport"] };
    const open = (docs: SupplierDocument[]) =>
      buildDossier(s, types, [], docs, TODAY)
        .tasks.filter((t) => t.type.alt_group === "Food safety assurance")
        .map((t) => t.type.key);
    expect(open([])).toEqual(["gfsi_certificate"]);
    expect(open([doc("transport_agreement", "approved", "2028-01-01")])).toEqual(["gfsi_certificate"]);
    expect(open([doc("gfsi_certificate", "approved", "2028-01-01")])).toEqual([]);
  });
  it("asks for the Listeria study only at step 5, without stopping deliveries", () => {
    const rte = {
      ...article,
      supplier_type: "raw_material",
      product_type: "private_label",
      ready_to_eat: true,
      shelf_life_days: 20,
    } as SupplierArticle;
    const answers = (["heat", "infant"] as const).map((question_key) => ({
      article_id: rte.id,
      question_key,
      value: false,
    }));
    expect(studyArticles([rte], [])).toEqual([]);
    expect(studyArticles([rte], answers)).toEqual([rte.id]);
    expect(studyArticles([{ ...rte, ph: 4.2 }], answers)).toEqual([]);
    expect(studyArticles([{ ...rte, ready_to_eat: false }], answers)).toEqual([]);
    expect(studyArticles([{ ...rte, product_type: "trade" }], answers)).toEqual([]);

    const study = (studyFor: string[], docs: SupplierDocument[] = []) => {
      const d = buildDossier(both, types, [rte], docs, TODAY, studyFor);
      return { d, slot: d.articleSlots[0].slots.find((s) => s.type.key === "listeria_study") };
    };
    expect(study([]).slot).toBeUndefined();
    const { d, slot } = study([rte.id]);
    expect(slot).toMatchObject({ required: true, todo: true, state: "missing" });
    expect(d.tasks.filter((t) => t.type.key === "listeria_study" && stopsDelivery(t))).toEqual([]);
    expect(d.tasks.some((t) => t.type.key === "listeria_study")).toBe(true);
    // Delivered earlier: stays visible, also when no longer asked.
    expect(
      study([], [doc("listeria_study", "approved", "2028-01-01", { article_id: rte.id })]).slot,
    ).toBeDefined();
  });
  it("articles keep their type when a supplier gets more types", () => {
    const st = [
      { key: "raw_material", kind: "goods" as const },
      { key: "service_transport", kind: "service" as const },
    ];
    expect(keepArticleType(["raw_material"], ["raw_material", "trade"], st)).toBe("raw_material");
    expect(keepArticleType(["service_transport"], ["service_transport", "trade"], st)).toBeNull();
    expect(keepArticleType(["raw_material"], ["trade", "auxiliary"], st)).toBeNull();
  });
});
