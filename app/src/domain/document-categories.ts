// The default chapters of an IFS / BRCGS quality manual. Kept in step with
// supabase/migrations/20261106000000_document_categories_and_files.sql (seed_document_categories).
// Names and descriptions are English and shown translated.
export const DEFAULT_CATEGORIES: {
  number: number;
  prefix: string;
  name: string;
  description: string;
  icon: string;
}[] = [
  {
    number: 1,
    prefix: "GEN",
    name: "General",
    description: "Contents, changes, definitions and standard reference",
    icon: "book-open",
  },
  {
    number: 2,
    prefix: "ORG",
    name: "Organisation",
    description: "Organisation, tasks and responsibilities",
    icon: "building",
  },
  {
    number: 3,
    prefix: "PRD",
    name: "Products and services",
    description: "Products and services",
    icon: "package",
  },
  {
    number: 4,
    prefix: "PRC",
    name: "Process flows and descriptions",
    description: "Site plan and process flow diagrams",
    icon: "workflow",
  },
  {
    number: 5,
    prefix: "PRP",
    name: "Prerequisite programmes",
    description: "Basic conditions for hygienic production",
    icon: "shield-check",
  },
  {
    number: 6,
    prefix: "HRA",
    name: "Hazard and risk analysis",
    description: "Hazard and risk analyses",
    icon: "triangle-alert",
  },
  {
    number: 7,
    prefix: "CCP",
    name: "Specific control measures",
    description: "Critical control points and their monitoring",
    icon: "target",
  },
  {
    number: 8,
    prefix: "OPS",
    name: "Realisation processes",
    description: "Purchasing, production, storage and delivery",
    icon: "factory",
  },
  {
    number: 9,
    prefix: "SUP",
    name: "Supporting processes",
    description: "Hygiene, cleaning, maintenance and training",
    icon: "wrench",
  },
  {
    number: 10,
    prefix: "MSR",
    name: "Measures",
    description: "Nonconformities, complaints, actions and traceability",
    icon: "clipboard-check",
  },
  {
    number: 11,
    prefix: "VAL",
    name: "Validation",
    description: "Validation of processes and shelf life",
    icon: "badge-check",
  },
  {
    number: 12,
    prefix: "VER",
    name: "Verification",
    description: "Audits, analyses and verification",
    icon: "search-check",
  },
  { number: 13, prefix: "APP", name: "Appendices", description: "Other appendices", icon: "paperclip" },
];

/** Next code in a category: its prefix plus the next free two-digit number (PRP-01, PRP-02, ...). */
export function nextDocumentCode(prefix: string, existingCodes: string[]): string {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)$`, "i");
  const max = existingCodes.reduce((m, c) => {
    const hit = re.exec(c.trim());
    return hit ? Math.max(m, Number(hit[1])) : m;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(2, "0")}`;
}
