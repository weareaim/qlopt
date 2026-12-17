// Machine validation: the release dossier for a new, replaced, changed or moved machine.
// Content from the prototype "Machine Vrijgave & Validatie" by Jan Posthumus (machine-validation-hub, lib/dossier.ts).
// The rules below mirror the database guard (db/migrations/0012_machine_validation.sql); the database decides,
// these functions let the screen show the same outcome before saving. Pure functions only, so they are tested.
import type {
  MachineValidation,
  MachineValidationSignoff,
  MvCheck,
  MvClass,
  MvStatus,
  MvTemplate,
} from "./types";

export const MV_CLASSES: MvClass[] = ["A", "B", "C"];

export const CHANGE_TYPES = ["New", "Replacement", "Modification", "Relocation"];
export const PRODUCT_STATUSES = ["Unpackaged product", "Packaged product", "Sealed packaging", "No product"];

/** The standard checklist. A dossier keeps its own copy, so changing this never alters an existing dossier. */
export const STANDARD_TEMPLATE: MvTemplate = {
  version: "qlopt-standard-2026-12",
  fields: [
    { key: "project_no", label: "Project or change number", group: "Project", type: "text" },
    { key: "started_on", label: "Start date", group: "Project", type: "date" },
    { key: "requested_by", label: "Requested by", group: "Project", type: "text" },
    { key: "department", label: "Department or line", group: "Project", type: "department" },
    { key: "supplier", label: "Supplier", group: "Machine", type: "text" },
    { key: "serial", label: "Serial number or year of manufacture", group: "Machine", type: "text" },
    { key: "change_type", label: "Type of change", group: "Machine", type: "select", options: CHANGE_TYPES },
    {
      key: "product_status",
      label: "Product status",
      group: "Machine",
      type: "select",
      options: PRODUCT_STATUSES,
    },
    { key: "reason", label: "Reason for the change", group: "Use", type: "textarea" },
    { key: "intended_use", label: "Intended use", group: "Use", type: "textarea" },
    { key: "products", label: "Product(s)", group: "Use", type: "textarea" },
    {
      key: "cleaning_method",
      label: "Cleaning method",
      group: "Use",
      type: "text",
      placeholder: "Dry, wet, CIP, COP, dismantling...",
    },
    {
      key: "conditions",
      label: "Process conditions and particulars",
      group: "Use",
      type: "textarea",
      placeholder:
        "Temperature, moisture, condensation, dust, oil or grease, allergens, compressed air, cutting blades...",
    },
  ],
  questions: [
    {
      key: "ccp",
      class: "A",
      text: "Is the machine part of a CCP, OPRP or legally critical control measure?",
    },
    {
      key: "critical_function",
      class: "A",
      text: "Does the machine affect killing, heating, cooling, freezing, detection, dosing of additives, labelling or allergens, or release criteria?",
    },
    {
      key: "product_contact",
      class: "B",
      text: "Does the machine come into direct or indirect contact with unpackaged product, product contact surfaces, compressed air or process water?",
    },
    {
      key: "hygiene_impact",
      class: "B",
      text: "Does the change affect cleaning, maintenance, breakage risk, lubricants, condensation, product build-up or hygienic design?",
    },
    {
      key: "equivalent",
      class: "C",
      text: "Is it only a replacement by a demonstrably equivalent machine without food safety impact?",
    },
    {
      key: "no_increased_risk",
      class: "C",
      text: "Based on the previous steps, has no increased risk to food safety, quality or legal compliance been found?",
    },
  ],
  groups: [
    {
      key: "release",
      title: "Basic release for all classes",
      items: [
        {
          key: "release.identified",
          text: "The machine is uniquely identifiable and included in the asset or machine register.",
        },
        {
          key: "release.documentation",
          text: "User manual, maintenance instruction and relevant technical documentation are available.",
        },
        {
          key: "release.ce",
          text: "CE marking, declaration of conformity or relevant commissioning documents have been reviewed by the technical department or HSE.",
        },
        {
          key: "release.installed",
          text: "The machine is installed according to its intended use, placed stably and accessible for inspection, cleaning and maintenance.",
        },
        {
          key: "release.legal",
          text: "Special legal obligations have been assessed, for example X-ray (ANVS), pressure equipment, ATEX, refrigerants or gas installations.",
        },
        {
          key: "release.glass",
          text: "Parts with a risk of glass or brittle material are included in the glass and hard plastics check or are demonstrably not relevant.",
        },
        {
          key: "release.maintenance",
          text: "The machine is included in the maintenance system, including critical wear parts and preventive maintenance frequency.",
        },
        {
          key: "release.calibration",
          text: "Measuring equipment and sensors critical to food safety, quality or legal requirements are included in the calibration or verification programme.",
        },
        {
          key: "release.lubricants",
          text: "Lubricants, hydraulic oil and technical auxiliaries are food grade where incidental contact is reasonably possible.",
        },
        {
          key: "release.open_items",
          text: "Release after installation is only allowed after review of open actions and residual risk.",
        },
      ],
    },
    {
      key: "food_contact",
      title: "Food contact materials and GMP",
      notice: "For class A and B, or when materials can touch the product.",
      classes: ["A", "B"],
      items: [
        {
          key: "food_contact.identified",
          text: "Product contact surfaces and indirect contact materials have been identified.",
        },
        {
          key: "food_contact.declaration",
          text: "For plastics, rubbers, hoses, gaskets, conveyor belts or coatings a declaration of compliance or suitability is available.",
        },
        {
          key: "food_contact.scope",
          text: "The declaration covers the intended use: type of food, contact time, temperature, cleaning and disinfection, and any fat, oil, acid or salt.",
        },
        {
          key: "food_contact.metal",
          text: "Stainless steel or metal is suitable for the intended environment, including the risk of corrosion from salt, marinade, cleaning agents or condensation.",
        },
        {
          key: "food_contact.migration",
          text: "Adhesives, sealants, coatings and printed parts cannot migrate, crumble or end up in the product during normal use.",
        },
        {
          key: "food_contact.porous",
          text: "There is no wood, porous or damaged material in the product or hygiene zone, unless allowed with a justification.",
        },
        {
          key: "food_contact.supplier",
          text: "The supplier has confirmed that the materials meet the relevant EU food contact legislation or an equivalent justification.",
        },
      ],
    },
    {
      key: "hygienic_design",
      title: "EHEDG hygienic design and cleanability",
      notice: "Add photos, declarations or inspection evidence per check.",
      classes: ["A", "B"],
      items: [
        {
          key: "hygienic_design.cleanable",
          text: "The machine can be cleaned and inspected without unreasonable dismantling or unsafe handling.",
        },
        {
          key: "hygienic_design.dead_zones",
          text: "No dead corners, crevices, open box sections, product build-up or poorly accessible zones are visible.",
        },
        {
          key: "hygienic_design.surfaces",
          text: "Product contact surfaces are smooth, intact, well finished and free of damage, rust or flaking.",
        },
        {
          key: "hygienic_design.welds",
          text: "Welds and joints are smoothly finished and do not form hiding places for dirt or microorganisms.",
        },
        {
          key: "hygienic_design.condensation",
          text: "The machine prevents or limits condensation above unpackaged product or product contact surfaces.",
        },
        {
          key: "hygienic_design.covers",
          text: "Covers or shielding prevent contamination from overhead parts, cable trays, bearings, motors or structural parts.",
        },
        {
          key: "hygienic_design.fasteners",
          text: "Fasteners cannot come loose into the product or open product carriers; they are secured where needed.",
        },
        {
          key: "hygienic_design.residues",
          text: "Cleaning leaves no risk of remaining water, chemicals or product residues.",
        },
        {
          key: "hygienic_design.agents",
          text: "Cleaning and disinfection agents are suitable for the materials and the intended cleaning.",
        },
        {
          key: "hygienic_design.repeatable",
          text: "After maintenance or dismantling, hygienic release can be carried out repeatably.",
        },
      ],
    },
    {
      key: "cleaning",
      title: "Cleaning validation and hygiene verification",
      items: [
        {
          key: "cleaning.instruction",
          text: "A cleaning instruction has been written, or the existing instruction has demonstrably been updated.",
        },
        {
          key: "cleaning.parameters",
          text: "Frequency, method, agents, concentration, contact time and responsible person are recorded.",
        },
        {
          key: "cleaning.inspection_points",
          text: "Critical inspection points are named, including hard-to-reach places.",
        },
        {
          key: "cleaning.first",
          text: "The first cleaning has been carried out according to the instruction.",
        },
        {
          key: "cleaning.results",
          text: "The results of the first cleaning are acceptable according to the set criteria.",
        },
        {
          key: "cleaning.corrective",
          text: "If results deviated, corrective actions have been carried out and a re-check was found acceptable.",
        },
      ],
    },
    {
      key: "functional",
      title: "Functional validation",
      notice:
        "Record the acceptance criteria before testing and test under representative or worst-case conditions.",
      classes: ["A", "B"],
      items: [
        { key: "functional.criteria", text: "Acceptance criteria were recorded in advance." },
        {
          key: "functional.conditions",
          text: "The test was carried out under representative or worst-case conditions.",
        },
        {
          key: "functional.involved",
          text: "Operator, technical department and QA were involved where relevant.",
        },
        {
          key: "functional.deviations",
          text: "Deviations have been assessed for food safety, quality and legal compliance.",
        },
        {
          key: "functional.retest",
          text: "A repeat test was carried out if the first result was not acceptable.",
        },
        {
          key: "functional.suitable",
          text: "The results show that the machine is suitable for its intended use.",
        },
      ],
    },
    {
      key: "haccp",
      title: "HACCP and documentation review",
      items: [
        { key: "haccp.flow", text: "The process flow diagram has been reviewed and updated where needed." },
        {
          key: "haccp.analysis",
          text: "The HACCP hazard and risk analysis has been reviewed for new or changed hazards.",
        },
        {
          key: "haccp.ccp",
          text: "The CCP/OPRP overview and control measures have been reviewed and updated where needed.",
        },
        {
          key: "haccp.prp",
          text: "Prerequisite programmes have been reviewed, such as cleaning, maintenance, calibration, glass and brittle material, allergens, pest control and foreign bodies.",
        },
        {
          key: "haccp.specifications",
          text: "Product specifications, labels or customer agreements have been reviewed when the process or product characteristics change.",
        },
        {
          key: "haccp.authorities",
          text: "Notification to the inspection service (EKS/NVWA), approval or customer has been assessed where applicable.",
        },
        {
          key: "haccp.training",
          text: "Employees have been instructed or trained before release where operation, cleaning, CCP/OPRP or safety changes.",
        },
      ],
    },
  ],
  classes: {
    A: {
      label: "Class A",
      note: "full validation",
      why: "The machine is (part of) a critical control measure or directly determines a food safety or release criterion. Failure can lead to unsafe product or a legal breach.",
      cleaning:
        "Validation before regular production or demonstrable positive release; at least visual and additionally ATP, protein, allergens or microbiology depending on the risk.",
    },
    B: {
      label: "Class B",
      note: "shortened validation",
      why: "The machine has product contact or the change affects cleaning, maintenance or hygienic design. There is a real risk of contamination, but no direct CCP or OPRP function.",
      cleaning:
        "Hygiene verification at the first cleaning and inclusion in the cleaning programme; ATP or swab with product contact or microbial risk.",
    },
    C: {
      label: "Class C",
      note: "verification and release",
      why: "Equivalent replacement or no increased risk found. Verification of the installation and release is enough.",
      cleaning: "Visual release only, and inclusion in the cleaning and inspection round where relevant.",
    },
  },
  signoffs: [
    { key: "qa", label: "QA" },
    { key: "technical", label: "Technical department" },
    { key: "production", label: "Production" },
    { key: "hygiene", label: "Cleaning and hygiene" },
    { key: "hse", label: "Health and safety" },
    { key: "management", label: "Management", classes: ["A"] },
  ],
};

/** Texts held in the template, for the translation check. */
export function templateTexts(t: MvTemplate = STANDARD_TEMPLATE): string[] {
  return [
    ...t.fields.flatMap((f) => [
      f.label,
      f.group,
      ...(f.options ?? []),
      ...(f.placeholder ? [f.placeholder] : []),
    ]),
    ...t.questions.map((q) => q.text),
    ...t.groups.flatMap((g) => [g.title, ...(g.notice ? [g.notice] : []), ...g.items.map((i) => i.text)]),
    ...Object.values(t.classes).flatMap((c) => [c.label, c.note, c.why, c.cleaning]),
    ...t.signoffs.map((s) => s.label),
  ];
}

type Decision = MachineValidation["decision"];

/** The first question answered "yes" decides the class (same as mv_class in the database). */
export function classOf(t: MvTemplate, decision: Decision): MvClass | null {
  return t.questions.find((q) => decision[q.key] === true)?.class ?? null;
}

/** Index of the question that decides the class, or -1. */
export function decidingIndex(t: MvTemplate, decision: Decision): number {
  return t.questions.findIndex((q) => decision[q.key] === true);
}

/** Whether a group or sign-off applies to a class: no list means every class. */
export function applies(part: { classes?: MvClass[] }, cls: MvClass | null): boolean {
  return cls !== null && (!part.classes || part.classes.includes(cls));
}

export function relevantItemKeys(t: MvTemplate, cls: MvClass | null): string[] {
  return t.groups.filter((g) => applies(g, cls)).flatMap((g) => g.items.map((i) => i.key));
}

export interface Progress {
  total: number;
  answered: number;
  nok: number;
  percent: number;
}

export function progressOf(t: MvTemplate, checks: Record<string, MvCheck>, cls: MvClass | null): Progress {
  const keys = relevantItemKeys(t, cls);
  const answered = keys.filter((k) => checks[k]?.status).length;
  const nok = keys.filter((k) => checks[k]?.status === "nok").length;
  return {
    total: keys.length,
    answered,
    nok,
    percent: keys.length ? Math.round((answered / keys.length) * 100) : 0,
  };
}

export function requiredSignoffs(t: MvTemplate, cls: MvClass | null) {
  return t.signoffs.filter((s) => applies(s, cls));
}

export function missingSignoffs(
  t: MvTemplate,
  cls: MvClass | null,
  signed: Pick<MachineValidationSignoff, "discipline">[],
) {
  return requiredSignoffs(t, cls).filter((s) => !signed.some((x) => x.discipline === s.key));
}

export type Blocker =
  | { kind: "class" }
  | { kind: "conclusion" }
  | { kind: "unanswered"; n: number }
  | { kind: "nok"; n: number }
  | { kind: "open_actions"; n: number }
  | { kind: "signoffs"; labels: string[] }
  | { kind: "required"; labels: string[] }
  | { kind: "conditions" };

/** What still stands in the way of this decision. Empty: the database will accept it. */
export function releaseBlockers(
  v: Pick<MachineValidation, "template" | "decision" | "checks" | "qa_conclusion" | "release_conditions"> &
    Partial<Pick<MachineValidation, "fields">>,
  decision: Exclude<MvStatus, "open">,
  signed: Pick<MachineValidationSignoff, "discipline">[],
  openActions: number,
): Blocker[] {
  const out: Blocker[] = [];
  const cls = classOf(v.template, v.decision);
  if (decision !== "rejected") {
    if (!cls) out.push({ kind: "class" });
    const p = progressOf(v.template, v.checks, cls);
    if (cls && p.answered < p.total) out.push({ kind: "unanswered", n: p.total - p.answered });
    if (decision === "released" && p.nok > 0) out.push({ kind: "nok", n: p.nok });
    if (decision === "released" && openActions > 0) out.push({ kind: "open_actions", n: openActions });
    const required = missingRequired(v.template, v.fields ?? {}, v.decision, v.checks);
    if (required.length) out.push({ kind: "required", labels: required.map((r) => r.label) });
    const missing = cls ? missingSignoffs(v.template, cls, signed) : [];
    if (missing.length) out.push({ kind: "signoffs", labels: missing.map((s) => s.label) });
    if (decision === "conditional" && !v.release_conditions?.trim()) out.push({ kind: "conditions" });
  }
  if (!v.qa_conclusion?.trim()) out.push({ kind: "conclusion" });
  return out;
}

/** Whether a check counts as proven: a remark or an attachment. */
export function hasEvidence(c: MvCheck | undefined): boolean {
  return Boolean(c?.evidence?.trim()) || Boolean(c?.files?.length);
}

export interface MissingRequired {
  part: "field" | "question" | "check";
  key: string;
  /** English source text, shown through tr(). */
  label: string;
}

/**
 * Required parts not filled yet (same as mv_required_missing in the database, 0023):
 * a required field needs a value; a required classification question needs an answer, unless an earlier
 * question already set the class; a required check of a group that applies needs a remark or attachment.
 */
export function missingRequired(
  t: MvTemplate,
  fields: Record<string, string>,
  decision: Decision,
  checks: Record<string, MvCheck>,
): MissingRequired[] {
  const out: MissingRequired[] = [];
  for (const f of t.fields)
    if (f.required && !(fields[f.key] ?? "").trim()) out.push({ part: "field", key: f.key, label: f.label });
  const deciding = decidingIndex(t, decision);
  t.questions.forEach((q, i) => {
    if (!q.required || (deciding !== -1 && i > deciding)) return;
    if (decision[q.key] !== true && decision[q.key] !== false)
      out.push({ part: "question", key: q.key, label: q.text });
  });
  const cls = classOf(t, decision);
  for (const g of t.groups) {
    if (!applies(g, cls)) continue;
    for (const i of g.items)
      if (i.required && !hasEvidence(checks[i.key])) out.push({ part: "check", key: i.key, label: i.text });
  }
  return out;
}

/** The disciplines a template knows, as roles to assign. */
export function roleOptions(t: MvTemplate): { key: string; label: string }[] {
  return t.signoffs.map((s) => ({ key: s.key, label: s.label }));
}

/** Whether a field, question or check is for a role; no filter shows everything. */
export function forRole(part: { roles?: string[] }, role: string | null): boolean {
  return role === null || (part.roles ?? []).includes(role);
}

/** A new dossier: a copy of the template, so later template changes leave it as it is. */
export function newDossier(
  template: MvTemplate = STANDARD_TEMPLATE,
): Pick<MachineValidation, "template" | "decision" | "checks" | "files" | "fields"> {
  return { template: structuredClone(template), decision: {}, checks: {}, files: [], fields: {} };
}
