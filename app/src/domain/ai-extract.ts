// Reading form input from an uploaded document (photo, scan, PDF, Word, text).
// Shared by the browser (upload bar) and the server (/api/extract). Pure functions only, so they are tested.

/** One form field as the AI sees it: the same data as the form's FieldDef, without UI details. */
export interface ExtractField {
  name: string;
  label: string;
  type: "text" | "date" | "email" | "number" | "textarea" | "select" | "switch";
  required?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
}

/** What a form accepts. Without a profile a form shows no upload. */
export interface DocumentProfile {
  /** What the form registers, in plain words for the AI, e.g. "an incoming delivery of raw materials". */
  entity: string;
  /** Document kinds that belong to this form, e.g. ["delivery note", "CMR", "certificate of analysis"]. */
  accepts: string[];
  /** Extra reading instructions for this form. */
  instructions?: string;
  /** Fields the AI never fills, such as decisions that belong to a person. */
  neverFill?: string[];
  /** Save at once when everything is read with high confidence. Default true. */
  autoSave?: boolean;
}

export type Confidence = "high" | "medium" | "low";

export interface ExtractedValue {
  value: unknown;
  confidence: Confidence;
  /** Where in the document it was found, short. */
  source?: string;
}

export interface ExtractResult {
  /** Id of the stored extraction, used to link it to the saved record. */
  id: string;
  path: string;
  fileName: string;
  documentType: string;
  matches: boolean;
  reason: string;
  values: Record<string, ExtractedValue>;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const ACCEPT_ATTR = ".pdf,.jpg,.jpeg,.png,.webp,.gif,.docx,.txt,.csv,.eml,image/*,application/pdf";

/** JSON schema for the value of one field. Every value may be null: unknown stays empty. */
function valueSchema(f: ExtractField): Record<string, unknown> {
  switch (f.type) {
    case "number":
      return { type: ["number", "null"] };
    case "switch":
      return { type: ["boolean", "null"] };
    case "date":
      return { type: ["string", "null"], description: "Date as YYYY-MM-DD." };
    case "select":
      return {
        type: ["string", "null"],
        enum: [...(f.options ?? []).map((o) => o.value), null],
        description: `One of: ${(f.options ?? []).map((o) => `${o.value} (${o.label})`).join(", ")}.`,
      };
    default:
      return { type: ["string", "null"] };
  }
}

/** Tool schema the model must answer with: document check plus one entry per fillable field. */
export function buildToolSchema(fields: ExtractField[], profile: DocumentProfile) {
  const fillable = fields.filter((f) => !profile.neverFill?.includes(f.name));
  const properties: Record<string, unknown> = {};
  for (const f of fillable) {
    properties[f.name] = {
      type: "object",
      description: [f.label, f.hint].filter(Boolean).join(". "),
      properties: {
        value: valueSchema(f),
        confidence: { type: "string", enum: ["high", "medium", "low"] },
        source: { type: "string", description: "Where in the document, max 80 characters." },
      },
      required: ["value", "confidence"],
    };
  }
  return {
    type: "object",
    properties: {
      document_type: { type: "string", description: "What kind of document this is, in a few words." },
      matches: {
        type: "boolean",
        description: "True when the document is one of the accepted kinds for this form.",
      },
      reason: { type: "string", description: "One short sentence explaining the match or mismatch." },
      fields: { type: "object", properties, required: fillable.map((f) => f.name) },
    },
    required: ["document_type", "matches", "reason", "fields"],
  };
}

export function buildPrompt(
  fields: ExtractField[],
  profile: DocumentProfile,
  locale: "en" | "nl",
  today: string,
) {
  const lines = [
    `You read a document for a food-safety quality system. The form registers ${profile.entity}.`,
    `Accepted document kinds: ${profile.accepts.join(", ")}.`,
    "First decide whether the document is one of those kinds. If it is not, set matches to false and leave every value null.",
    "If it is, read the value of each field from the document.",
    "Rules:",
    "- Only use what is in the document. Never guess or invent a value: unknown means null.",
    "- Dates as YYYY-MM-DD. Today is " + today + "; a date without a year is in the last twelve months.",
    "- Numbers as numbers, with a decimal point. A decimal comma in the document (4,5) means 4.5.",
    "- For a choice field, use one of the listed values, or null when none fits.",
    "- confidence high: printed clearly and unambiguous. medium: readable but you had to interpret. low: unclear, handwritten or partly hidden.",
    `- Write document_type, reason and source in ${locale === "nl" ? "Dutch" : "English"}.`,
  ];
  if (profile.instructions) lines.push(profile.instructions);
  lines.push(
    "Fields: " +
      fields
        .filter((f) => !profile.neverFill?.includes(f.name))
        .map((f) => `${f.name} (${f.label}${f.required ? ", required" : ""})`)
        .join("; "),
  );
  return lines.join("\n");
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONF: Confidence[] = ["high", "medium", "low"];

/** Keeps only values that fit their field. The model's answer is never trusted as is. */
export function cleanValues(
  raw: unknown,
  fields: ExtractField[],
  profile: DocumentProfile,
): Record<string, ExtractedValue> {
  const out: Record<string, ExtractedValue> = {};
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  for (const f of fields) {
    if (profile.neverFill?.includes(f.name)) continue;
    const entry = obj[f.name] as { value?: unknown; confidence?: unknown; source?: unknown } | undefined;
    if (!entry || entry.value === null || entry.value === undefined) continue;
    const confidence = CONF.includes(entry.confidence as Confidence)
      ? (entry.confidence as Confidence)
      : "low";
    const source = typeof entry.source === "string" ? entry.source.slice(0, 120) : undefined;
    let v: unknown = entry.value;
    switch (f.type) {
      case "number":
        if (typeof v === "string") v = Number(v.replace(",", "."));
        if (typeof v !== "number" || !Number.isFinite(v)) continue;
        break;
      case "switch":
        if (typeof v !== "boolean") continue;
        break;
      case "date":
        if (typeof v !== "string" || !DATE_RE.test(v) || Number.isNaN(Date.parse(v))) continue;
        break;
      case "select":
        if (typeof v !== "string" || !(f.options ?? []).some((o) => o.value === v)) continue;
        break;
      default:
        if (typeof v !== "string" || !v.trim()) continue;
        v = v.trim().slice(0, f.type === "textarea" ? 4000 : 300);
    }
    out[f.name] = { value: v, confidence, ...(source ? { source } : {}) };
  }
  return out;
}

/** Required fields still empty after merging what was read into the form. */
export function missingRequired(fields: ExtractField[], values: Record<string, unknown>): ExtractField[] {
  return fields.filter((f) => {
    if (!f.required || f.type === "switch") return false;
    const v = values[f.name];
    return v === null || v === undefined || (typeof v === "string" && !v.trim());
  });
}

/** Whether the read values are good enough to save without anyone looking at the form. */
export function canAutoSave(
  result: Pick<ExtractResult, "matches" | "values">,
  fields: ExtractField[],
  merged: Record<string, unknown>,
  profile: DocumentProfile,
): boolean {
  if (profile.autoSave === false || !result.matches) return false;
  if (missingRequired(fields, merged).length) return false;
  const read = Object.values(result.values);
  return read.length > 0 && read.every((v) => v.confidence === "high");
}
