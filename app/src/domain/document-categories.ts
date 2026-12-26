// The chapters of the Qlopt example handbook (Handboek Qlopt), each with its own code. Kept in step with
// db/migrations/0024_handbook_chapters.sql (handbook_chapters). Names and descriptions are English and shown translated.
export const DEFAULT_CATEGORIES: {
  number: number;
  prefix: string;
  name: string;
  description: string;
  icon: string;
}[] = [
  {
    number: 1,
    prefix: "IN",
    name: "Introduction and standards",
    description: "Contents, legislation, definitions and references to the standards",
    icon: "book-open",
  },
  {
    number: 2,
    prefix: "OL",
    name: "Organisation and leadership",
    description: "Company, policy, structure, responsibilities and management review",
    icon: "building",
  },
  {
    number: 3,
    prefix: "AD",
    name: "Product range and services",
    description: "Description of products and services",
    icon: "package",
  },
  {
    number: 4,
    prefix: "PO",
    name: "Process overviews",
    description: "Site plan and process flow diagrams",
    icon: "workflow",
  },
  {
    number: 5,
    prefix: "BV",
    name: "Prerequisites",
    description: "Basic conditions for hygienic production",
    icon: "shield-check",
  },
  {
    number: 6,
    prefix: "RB",
    name: "Risk assessment",
    description: "Hazard and risk analyses",
    icon: "triangle-alert",
  },
  {
    number: 7,
    prefix: "PP",
    name: "Primary processes",
    description: "Purchasing, sales, receipt, storage, production and dispatch",
    icon: "factory",
  },
  {
    number: 8,
    prefix: "BO",
    name: "Operations and support",
    description: "Hygiene, cleaning, pest control, allergens, maintenance, measuring equipment and staff",
    icon: "wrench",
  },
  {
    number: 9,
    prefix: "IV",
    name: "Incidents and improvement",
    description: "Corrective actions, traceability, complaints, recall and food defence",
    icon: "clipboard-check",
  },
  {
    number: 10,
    prefix: "VW",
    name: "Validation and change management",
    description: "Validation of control measures and product and process development",
    icon: "badge-check",
  },
  {
    number: 11,
    prefix: "MV",
    name: "Monitoring and verification",
    description: "Verification, internal audits, supplier assessment and product verification",
    icon: "search-check",
  },
];

/**
 * Next code in a category: its prefix plus the next free two-digit number, written as in the handbook
 * (IN01, IN02, ...). Appendices and forms (OL02-BL01, IN04.01) count as their main document; codes from
 * before the handbook (PRP-03) count too.
 */
export function nextDocumentCode(prefix: string, existingCodes: string[]): string {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-?(\\d+)`, "i");
  const max = existingCodes.reduce((m, c) => {
    const hit = re.exec(c.trim());
    return hit ? Math.max(m, Number(hit[1])) : m;
  }, 0);
  return `${prefix}${String(max + 1).padStart(2, "0")}`;
}
