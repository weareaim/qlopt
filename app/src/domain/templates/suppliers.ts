// Standard set for supplier management: supplier types and the documents asked of each type.
// From Jan Posthumus' supplier app (seed.ts, based on a purchasing procedure for a food producer), made general:
// no customer name or procedure numbering. Texts are English source texts shown through tr(); Dutch in
// src/lib/i18n/nl/part10.ts. An organisation gets a copy (installSupplierStandard) and may change it later.
// Keys never change: documents of suppliers refer to them.

export interface SupplierTypeTemplate {
  key: string;
  name: string;
  kind: "goods" | "service";
  description?: string;
  /** Suppliers of this type are linked to product groups of the hazard analysis. */
  uses_product_groups?: boolean;
  sort: number;
}

export interface DocumentTypeTemplate {
  key: string;
  name: string;
  /** supplier: one per supplier; article: one per article. */
  scope: "supplier" | "article";
  supplier_types: string[];
  /** Months valid after approval; null is unlimited (or the date on the document, such as a certificate). */
  validity_months: number | null;
  required?: boolean;
  /** Documents with the same group are alternatives: one of them is enough. */
  alt_group?: string;
  /**
   * Only required when an answer in the supplier specification says so (phase 5).
   * Together with alt_group: only shown as an alternative when the answer says so.
   */
  required_when?: string;
  /** Can be filled in online with this form (src/domain/forms/standard.ts). */
  form?: string;
  /** Heading on the supplier's page, for example PPWR. */
  section?: string;
  /** An approved version counts as a certificate (goods in, agent, reports). */
  is_certificate?: boolean;
  description?: string;
  sort: number;
}

export const SUPPLIER_TYPES: SupplierTypeTemplate[] = [
  { key: "raw_material", name: "Raw materials", kind: "goods", uses_product_groups: true, sort: 10 },
  {
    key: "auxiliary",
    name: "Additives and processing aids",
    kind: "goods",
    uses_product_groups: true,
    sort: 20,
  },
  { key: "trade", name: "Trade goods", kind: "goods", sort: 30 },
  {
    key: "packaging_contact",
    name: "Primary packaging",
    kind: "goods",
    description: "Packaging in direct contact with the product.",
    sort: 40,
  },
  {
    key: "packaging_other",
    name: "Other packaging",
    kind: "goods",
    description: "Outer and transport packaging, not in direct contact with the product.",
    sort: 45,
  },
  {
    key: "contact_material",
    name: "Materials in contact with the product",
    kind: "goods",
    description: "Conveyor belts, crates, gloves, aprons, skewers, clips, strings.",
    sort: 50,
  },
  { key: "lubricant", name: "Lubricants (possibly) in contact with the product", kind: "goods", sort: 60 },
  { key: "cleaning", name: "Cleaning and disinfection agents", kind: "goods", sort: 70 },
  { key: "service_production", name: "Service: outsourced production", kind: "service", sort: 100 },
  { key: "service_pest", name: "Service: pest control", kind: "service", sort: 110 },
  { key: "service_maintenance", name: "Service: maintenance and repairs", kind: "service", sort: 120 },
  { key: "service_transport", name: "Service: outsourced transport", kind: "service", sort: 130 },
  { key: "service_storage", name: "Service: outsourced storage", kind: "service", sort: 140 },
  { key: "service_staffing", name: "Service: hired staff and freelancers", kind: "service", sort: 150 },
  { key: "service_lab", name: "Service: laboratory", kind: "service", sort: 160 },
  { key: "service_training", name: "Service: food safety training", kind: "service", sort: 170 },
  { key: "service_consultancy", name: "Service: external consultancy", kind: "service", sort: 180 },
  { key: "service_agency", name: "Service: employment agency", kind: "service", sort: 190 },
  { key: "service_waste_animal", name: "Waste disposal: animal by-products", kind: "service", sort: 200 },
  { key: "service_waste", name: "Waste disposal: residual waste", kind: "service", sort: 210 },
  {
    key: "service_it",
    name: "Service: IT, software and automation",
    kind: "service",
    description: "Cloud, labelling, ERP, WMS, LIMS, weighing and measuring systems, process automation.",
    sort: 220,
  },
  { key: "service_other", name: "Service provider (other)", kind: "service", sort: 290 },
];

const FOOD = ["raw_material", "auxiliary", "trade"];
const ASSURANCE = "Food safety assurance";
const PPWR = "PPWR (packaging regulation)";
const FOOD_CONTACT = "Food contact (primary packaging)";
const FOOD_GRADE = "Food grade";

export const DOCUMENT_TYPES: DocumentTypeTemplate[] = [
  // Per supplier
  {
    key: "code_of_conduct",
    name: "Supplier code of conduct (signed)",
    scope: "supplier",
    supplier_types: [
      ...FOOD,
      "packaging_contact",
      "packaging_other",
      "contact_material",
      "lubricant",
      "cleaning",
      "service_production",
    ],
    validity_months: null,
    sort: 5,
  },
  {
    key: "supplier_specification",
    name: "Supplier specification",
    scope: "supplier",
    supplier_types: FOOD,
    validity_months: 36,
    description:
      "Company type, quality system, control of the relevant hazards (Informatieblad 64) and allergens. Can be filled in online. Reassess every 3 years.",
    sort: 10,
  },
  {
    key: "gfsi_certificate",
    name: "GFSI certificate (BRCGS, IFS, FSSC 22000; for transport and storage also BRCGS S&D)",
    scope: "supplier",
    supplier_types: [...FOOD, "service_production", "service_transport", "service_storage"],
    validity_months: null,
    alt_group: ASSURANCE,
    is_certificate: true,
    description:
      "The scope covers the purchased product. QA fills in the expiry date of the certificate when approving.",
    sort: 20,
  },
  {
    key: "supplier_audit",
    name: "Supplier audit (report)",
    scope: "supplier",
    // For goods the customer carries out the audit itself, when chosen under Informatieblad 64.
    supplier_types: ["service_production"],
    validity_months: 36,
    alt_group: ASSURANCE,
    description:
      "Audit by a demonstrably competent auditor: product safety, traceability, HACCP, food defence, food fraud and GMP. For outsourced production: audit or inspection against IFS or BRCGS.",
    sort: 21,
  },
  {
    key: "self_assessment",
    name: "Self-assessment food defence and food fraud",
    scope: "supplier",
    supplier_types: ["raw_material", "auxiliary"],
    validity_months: 36,
    required: false,
    required_when: "no_gfsi",
    alt_group: ASSURANCE,
    description:
      "Only for suppliers without GFSI certificate assessed as low risk. Both forms (one PDF is fine). Verify traceability at the start and periodically.",
    sort: 22,
  },
  {
    key: "transport_agreement",
    name: "Transport agreement",
    scope: "supplier",
    supplier_types: ["service_transport"],
    validity_months: 36,
    alt_group: ASSURANCE,
    sort: 23,
  },
  {
    key: "storage_agreement",
    name: "Storage agreement",
    scope: "supplier",
    supplier_types: ["service_storage"],
    validity_months: 36,
    alt_group: ASSURANCE,
    sort: 24,
  },
  {
    key: "gfsi_audit_report",
    name: "GFSI audit report (complete)",
    scope: "supplier",
    supplier_types: [...FOOD, "service_production"],
    validity_months: null,
    required: false,
    required_when: "ib64_gfsi",
    description:
      "Required when the supplier controls the relevant hazards through its GFSI certificate with audit report. The report must show that those hazards are controlled.",
    sort: 25,
  },
  {
    key: "animal_welfare",
    name: "Animal welfare certificate (with product list)",
    scope: "supplier",
    supplier_types: FOOD,
    validity_months: 6,
    required: false,
    required_when: "animal_welfare",
    description: "Verify at least every six months in the scheme's database.",
    sort: 30,
  },
  {
    key: "producer_documents",
    name: "Specification and declarations directly from the producer",
    scope: "supplier",
    supplier_types: FOOD,
    validity_months: 36,
    required: false,
    required_when: "trader_without_ab",
    description: "When buying through a trader not certified for BRCGS Agents and Brokers.",
    sort: 35,
  },
  {
    key: "production_agreement",
    name: "Agreement on outsourced production",
    scope: "supplier",
    supplier_types: ["service_production"],
    validity_months: 36,
    sort: 40,
  },
  {
    key: "allergens_site",
    name: "Allergen information (line and whole site)",
    scope: "supplier",
    supplier_types: ["service_production"],
    validity_months: 36,
    sort: 41,
  },
  {
    key: "pest_certificate",
    name: "Pest management certificate (IPM)",
    scope: "supplier",
    supplier_types: ["service_pest"],
    validity_months: null,
    is_certificate: true,
    description: "Legal requirement. Check it in the public register.",
    sort: 50,
  },
  {
    key: "pest_risk_assessment",
    name: "Risk assessment by the pest controller",
    scope: "supplier",
    supplier_types: ["service_pest"],
    validity_months: 12,
    sort: 51,
  },
  {
    key: "pest_qualifications",
    name: "Qualifications of the inspectors",
    scope: "supplier",
    supplier_types: ["service_pest"],
    validity_months: null,
    sort: 52,
  },
  {
    key: "pest_sds",
    name: "Safety data sheets of the products used (with authorisation number)",
    scope: "supplier",
    supplier_types: ["service_pest"],
    validity_months: 36,
    sort: 53,
  },
  {
    key: "maintenance_agreement",
    name: "Maintenance agreement or confirmation of our requirements",
    scope: "supplier",
    supplier_types: ["service_maintenance"],
    validity_months: 36,
    description:
      "When the contractor brings its own lubricants: a specification per product showing it is food grade.",
    sort: 60,
  },
  {
    key: "staffing_agreement",
    name: "Agreement with requirements for the services or tasks",
    scope: "supplier",
    supplier_types: ["service_staffing"],
    validity_months: null,
    sort: 70,
  },
  {
    key: "iso17025",
    name: "ISO 17025 accreditation",
    scope: "supplier",
    supplier_types: ["service_lab"],
    validity_months: null,
    is_certificate: true,
    description: "For analyses under Regulation (EC) 2073/2005.",
    sort: 80,
  },
  {
    key: "training_content",
    name: "Content of the training",
    scope: "supplier",
    supplier_types: ["service_training"],
    validity_months: null,
    sort: 90,
  },
  {
    key: "agency_certificate",
    name: "Quality mark of the employment agency",
    scope: "supplier",
    supplier_types: ["service_agency"],
    validity_months: 12,
    is_certificate: true,
    sort: 100,
  },
  {
    key: "animal_waste_approval",
    name: "Approval for animal by-products",
    scope: "supplier",
    supplier_types: ["service_waste_animal"],
    validity_months: null,
    sort: 110,
  },
  {
    key: "waste_approval",
    name: "Government approval for waste processing",
    scope: "supplier",
    supplier_types: ["service_waste"],
    validity_months: null,
    sort: 111,
  },
  {
    key: "it_agreement",
    name: "Agreement or SLA with cybersecurity terms",
    scope: "supplier",
    supplier_types: ["service_it"],
    validity_months: 36,
    description:
      "Access control, confidentiality, back-ups, change management, incident reporting (at once when food safety is affected), recovery and security of product, recipe, specification, label and traceability data.",
    sort: 120,
  },
  // Per article
  {
    key: "product_specification",
    name: "Product specification",
    scope: "article",
    supplier_types: [...FOOD, "lubricant"],
    validity_months: 36,
    description:
      "At least: ingredients, mandatory food information (Regulation 1169/2011), packaging, shelf life, microbiological criteria. Lubricant: food grade (NSF H1) and allergen status.",
    sort: 200,
  },
  {
    key: "allergen_declaration",
    name: "Allergen declaration",
    scope: "article",
    supplier_types: FOOD,
    validity_months: 36,
    description: "Can be filled in online, or upload the completed questionnaire.",
    sort: 210,
  },
  {
    key: "listeria_study",
    name: "Shelf-life study Listeria monocytogenes",
    scope: "article",
    supplier_types: FOOD,
    validity_months: 36,
    required: false,
    required_when: "listeria_study",
    description:
      "Predictive model, historical data or challenge test showing that Listeria stays at or below 100 cfu/g during the shelf life. With the parts of §5.3 of the NVWA handbook food microbiology.",
    sort: 215,
  },
  {
    key: "non_gmo",
    name: "Non-GMO declaration",
    scope: "article",
    supplier_types: ["auxiliary", "trade"],
    validity_months: 36,
    sort: 220,
  },
  {
    key: "packaging_specification",
    name: "Packaging product specification",
    scope: "article",
    supplier_types: ["packaging_contact"],
    validity_months: 36,
    section: FOOD_CONTACT,
    description: "Specification showing that the packaging is suitable for the products it is meant for.",
    sort: 225,
  },
  {
    key: "food_grade_doc",
    name: "Food grade declaration (DoC)",
    scope: "article",
    supplier_types: ["packaging_contact"],
    validity_months: 36,
    section: FOOD_CONTACT,
    alt_group: FOOD_GRADE,
    description:
      "With migration test data and conditions, and the declaration that the packaging meets Regulations (EC) 1935/2004, (EC) 2023/2006 and (EU) 10/2011.",
    sort: 226,
  },
  {
    key: "packaging_requirements",
    name: "Requirements for primary packaging (signed)",
    scope: "article",
    supplier_types: ["packaging_contact"],
    validity_months: 36,
    section: FOOD_CONTACT,
    alt_group: FOOD_GRADE,
    description: "Can be filled in online, or upload the signed form. Instead of the food grade declaration.",
    sort: 227,
  },
  {
    key: "ppwr_doc",
    name: "PPWR declaration of conformity (Regulation (EU) 2025/40)",
    scope: "article",
    supplier_types: ["packaging_contact", "packaging_other"],
    validity_months: 36,
    section: PPWR,
    description:
      "Can be filled in online, or upload the manufacturer's EU declaration of conformity. The packaging regulation applies from 12 August 2026: heavy metals (lead, cadmium, mercury and hexavalent chromium together at most 100 mg/kg), PFAS in food packaging, recyclability and recycled content.",
    sort: 230,
  },
  {
    key: "conformity_declaration",
    name: "Declaration of conformity (1935/2004; plastics also 10/2011)",
    scope: "article",
    supplier_types: ["contact_material"],
    validity_months: 36,
    description: "Stainless steel: grade 304 or higher.",
    sort: 231,
  },
  {
    key: "design_drawing",
    name: "Design drawing",
    scope: "article",
    supplier_types: ["packaging_contact", "packaging_other"],
    validity_months: 36,
    required: false,
    section: PPWR,
    sort: 233,
  },
  {
    key: "substances_of_concern",
    name: "Substances of concern",
    scope: "article",
    supplier_types: ["packaging_contact", "packaging_other"],
    validity_months: 36,
    section: PPWR,
    sort: 234,
  },
  {
    key: "pfas_results",
    name: "PFAS test results",
    scope: "article",
    supplier_types: ["packaging_contact", "packaging_other"],
    validity_months: 36,
    required: false,
    section: PPWR,
    description: "Not required yet; expected to become required. Kept when the supplier has them.",
    sort: 236,
  },
  {
    key: "safety_data_sheet",
    name: "Safety data sheet (SDS, 16 sections)",
    scope: "article",
    supplier_types: ["cleaning"],
    validity_months: 36,
    sort: 270,
  },
  {
    key: "product_information_sheet",
    name: "Product information sheet (disinfectant with authorisation number)",
    scope: "article",
    supplier_types: ["cleaning"],
    validity_months: 36,
    sort: 280,
  },
];

/** The supplier type for a supplier of the earlier "kind" list. */
export function typeForKind(kind: string): string {
  const k = kind.toLowerCase();
  if (k.includes("packag")) return "packaging_contact";
  if (k.includes("transport")) return "service_transport";
  if (k.includes("service")) return "service_other";
  if (k.includes("trade")) return "trade";
  return "raw_material";
}

/** The earlier "kind" of a supplier, kept for reports: a service only when all its types are services. */
export function kindForTypes(keys: string[], types: { key: string; kind: string }[]): string | null {
  const own = types.filter((t) => keys.includes(t.key));
  if (!own.length) return null;
  return own.every((t) => t.kind === "service") ? "Service" : "Raw material";
}

/** Texts of the standard set, for the translation check. */
export function supplierTemplateTexts(): string[] {
  return [
    ...SUPPLIER_TYPES.flatMap((t) => [t.name, ...(t.description ? [t.description] : [])]),
    ...DOCUMENT_TYPES.flatMap((t) => [
      t.name,
      ...(t.description ? [t.description] : []),
      ...(t.alt_group ? [t.alt_group] : []),
      ...(t.section ? [t.section] : []),
    ]),
  ];
}

// Document types that can be filled in online (the forms are in src/domain/forms/standard.ts).
const FORM_OF: Record<string, string> = {
  supplier_specification: "supplier_specification",
  allergen_declaration: "allergens",
  packaging_requirements: "packaging_requirements",
  ppwr_doc: "ppwr",
};
for (const d of DOCUMENT_TYPES) if (FORM_OF[d.key]) d.form = FORM_OF[d.key];
