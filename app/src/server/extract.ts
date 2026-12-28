// Sends one uploaded document to the Claude API and returns what it read, checked against the form.
// The key lives in Cubli as ANTROPHIC_API (ANTHROPIC_API_KEY also works). Model via QLOPT_AI_MODEL.
import {
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  buildClassifyPrompt,
  buildClassifySchema,
  buildPrompt,
  buildToolSchema,
  cleanClassification,
  cleanValues,
  type ClassifyCandidate,
  type DocumentProfile,
  type ExtractField,
  type ExtractedValue,
} from "@/domain/ai-extract";
import type { ChainCertificateRead } from "@/domain/forms/standard";

export const AI_MODEL = process.env.QLOPT_AI_MODEL || "claude-sonnet-5-5";
const API_URL =
  (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "") + "/v1/messages";

export function aiKey(): string | null {
  return process.env.ANTROPHIC_API || process.env.ANTHROPIC_API_KEY || null;
}

/** A message the person can act on; the route passes it on as is. */
export class ExtractError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

type Block = Record<string, unknown>;

function kindOf(name: string, mime: string | null): "pdf" | "image" | "docx" | "text" | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if ((mime && IMAGE_TYPES.includes(mime)) || ["jpg", "jpeg", "png", "webp", "gif"].includes(ext))
    return "image";
  if (ext === "docx") return "docx";
  if ((mime ?? "").startsWith("text/") || ["txt", "csv", "eml"].includes(ext)) return "text";
  return null;
}

function imageMime(name: string, mime: string | null): string {
  if (mime && IMAGE_TYPES.includes(mime)) return mime;
  const ext = name.toLowerCase().split(".").pop();
  return ext === "png"
    ? "image/png"
    : ext === "webp"
      ? "image/webp"
      : ext === "gif"
        ? "image/gif"
        : "image/jpeg";
}

/** The document as a content block the model can read. */
export async function documentBlock(name: string, mime: string | null, data: Buffer): Promise<Block> {
  const kind = kindOf(name, mime);
  if (kind === "pdf") {
    if (data.length > MAX_PDF_BYTES)
      throw new ExtractError("This PDF is larger than 20 MB. Upload fewer pages.");
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: data.toString("base64") },
    };
  }
  if (kind === "image") {
    if (data.length > MAX_IMAGE_BYTES)
      throw new ExtractError("This photo is larger than 5 MB. Take it at a lower resolution or crop it.");
    return {
      type: "image",
      source: { type: "base64", media_type: imageMime(name, mime), data: data.toString("base64") },
    };
  }
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: data });
    return { type: "text", text: `Document text:\n${value.slice(0, 100_000)}` };
  }
  if (kind === "text")
    return { type: "text", text: `Document text:\n${data.toString("utf8").slice(0, 100_000)}` };
  throw new ExtractError("This file type cannot be read. Upload a photo, scan, PDF, Word file or text.");
}

export interface ReadResult {
  documentType: string;
  matches: boolean;
  reason: string;
  values: Record<string, ExtractedValue>;
}

interface ToolReply {
  stop_reason?: string | null;
  content?: { type: string; input?: Record<string, unknown> }[];
}

/**
 * An answer cut off at max_tokens still parses, but misses its last lines. Showing that as a finished
 * list would hide hazards or documents, so it is refused.
 */
export function complete(body: ToolReply): ToolReply {
  if (body.stop_reason === "max_tokens")
    throw new ExtractError(
      "This document is too long to read in one go. Split it into smaller parts and upload them one by one.",
      422,
    );
  return body;
}

/** One forced tool call to the Claude API; returns the tool input. */
async function callTool(doc: Block, prompt: string, name: string, description: string, schema: unknown) {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 4000,
      tools: [{ name, description, input_schema: schema }],
      tool_choice: { type: "tool", name },
      messages: [{ role: "user", content: [doc, { type: "text", text: prompt }] }],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[extract] Claude API", res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The document could not be read. Try again.",
      502,
    );
  }
  const body = complete((await res.json()) as ToolReply);
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The document could not be read. Try again.", 502);
  return input;
}

export async function readDocument(args: {
  name: string;
  mime: string | null;
  data: Buffer;
  fields: ExtractField[];
  profile: DocumentProfile;
  locale: "en" | "nl";
  today: string;
}): Promise<ReadResult> {
  const doc = await documentBlock(args.name, args.mime, args.data);
  const input = await callTool(
    doc,
    buildPrompt(args.fields, args.profile, args.locale, args.today),
    "report_document",
    "Report the document kind and the form values read from it.",
    buildToolSchema(args.fields, args.profile),
  );
  const matches = input.matches === true;
  return {
    documentType: String(input.document_type ?? "").slice(0, 120),
    matches,
    reason: String(input.reason ?? "").slice(0, 400),
    values: matches ? cleanValues(input.fields, args.fields, args.profile) : {},
  };
}

/** One line of a hazard analysis as the AI reads it from a PDF, Word file or photo. */
export interface HazardLine {
  group_code: string | null;
  group: string;
  hazard: string;
  category: string | null;
  likelihood: number | null;
  severity: number | null;
  risk: string | null;
  notes: string | null;
}

/**
 * Reads the table of a hazard analysis of raw materials (G&R): every product group with each hazard.
 * Used when the analysis is not an Excel file. The result is a proposal; QA confirms it before anything is saved.
 */
export async function readHazardTable(args: {
  name: string;
  mime: string | null;
  data: Buffer;
}): Promise<{ documentType: string; matches: boolean; reason: string; lines: HazardLine[] }> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const doc = await documentBlock(args.name, args.mime, args.data);
  const nullable = (type: string) => ({ type: [type, "null"] });
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 16000,
      tools: [
        {
          name: "report_hazard_analysis",
          description: "Report every product group and hazard of the hazard analysis, one line per hazard.",
          input_schema: {
            type: "object",
            properties: {
              document_type: { type: "string" },
              matches: {
                type: "boolean",
                description:
                  "True when the document is a hazard (and risk) analysis of raw materials or ingredients.",
              },
              reason: { type: "string" },
              lines: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    group_code: nullable("string"),
                    group: { type: "string", description: "Product group or raw material, as written." },
                    hazard: { type: "string", description: "The hazard, as written." },
                    category: {
                      ...nullable("string"),
                      description: "Kind as written: microbiological, chemical, physical or allergen.",
                    },
                    likelihood: {
                      ...nullable("integer"),
                      description: "Likelihood score, only when the document gives it.",
                    },
                    severity: {
                      ...nullable("integer"),
                      description: "Severity score, only when the document gives it.",
                    },
                    risk: {
                      ...nullable("string"),
                      description: "Risk class or score as written, e.g. 'Hoog' or '6'.",
                    },
                    notes: { ...nullable("string"), description: "Justification or source, short." },
                  },
                  required: ["group", "hazard"],
                },
              },
            },
            required: ["document_type", "matches", "reason", "lines"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "report_hazard_analysis" },
      messages: [
        {
          role: "user",
          content: [
            doc,
            {
              type: "text",
              text:
                "This document should be a hazard analysis of raw materials for a food business (in Dutch often 'gevaren- en risicoanalyse grondstoffen', G&R). " +
                "Copy every product group and every hazard in it, one line per hazard, in the original language and wording. " +
                "Do not add hazards that are not in the document and do not judge them yourself. Leave a value empty when the document does not give it. " +
                "When a product group heads several hazards, repeat it on each line.",
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[extract] hazard table", res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The document could not be read. Try again.",
      502,
    );
  }
  const body = complete((await res.json()) as ToolReply);
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The document could not be read. Try again.", 502);
  const str = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10 ? v : null);
  const lines = (Array.isArray(input.lines) ? input.lines : [])
    .slice(0, 2000)
    .map((l: Record<string, unknown>) => ({
      group_code: str(l.group_code, 40),
      group: str(l.group, 200) ?? "",
      hazard: str(l.hazard, 200) ?? "",
      category: str(l.category, 60),
      likelihood: int(l.likelihood),
      severity: int(l.severity),
      risk: str(l.risk, 100),
      notes: str(l.notes, 2000),
    }))
    .filter((l) => l.group && l.hazard);
  return {
    documentType: String(input.document_type ?? "").slice(0, 120),
    matches: input.matches === true,
    reason: String(input.reason ?? "").slice(0, 400),
    lines: input.matches === true ? lines : [],
  };
}

/**
 * Reads answers for an online form from a document the supplier already has (an earlier specification,
 * a questionnaire, a certificate). Only the given targets, only what the document states; the supplier
 * confirms every proposal before it is used.
 */
export async function readFormAnswers(args: {
  name: string;
  mime: string | null;
  data: Buffer;
  formTitle: string;
  targets: { key: string; label: string; type: string; options?: string[] }[];
}): Promise<{ documentType: string; answers: { key: string; value: unknown; quote: string | null }[] }> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const doc = await documentBlock(args.name, args.mime, args.data);
  const fields = args.targets
    .map(
      (t) => `- ${t.key} (${t.type}): ${t.label}${t.options ? ` | options: ${t.options.join(" / ")}` : ""}`,
    )
    .join("\n");
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 8000,
      tools: [
        {
          name: "report_answers",
          description: "Report the form answers that the document states.",
          input_schema: {
            type: "object",
            properties: {
              document_type: { type: "string" },
              answers: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    key: { type: "string", description: "A field key from the list." },
                    value: {
                      description:
                        "For radio: exactly one of the options. For checks: an array of options. Dates as YYYY-MM-DD. Otherwise text as written.",
                    },
                    quote: {
                      type: ["string", "null"],
                      description: "The words in the document this answer rests on, short.",
                    },
                  },
                  required: ["key", "value"],
                },
              },
            },
            required: ["document_type", "answers"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "report_answers" },
      messages: [
        {
          role: "user",
          content: [
            doc,
            {
              type: "text",
              text:
                `A supplier fills in the form "${args.formTitle}" for a customer in the food industry. ` +
                "Read the attached document and report only the answers the document states clearly. " +
                "Use the exact option texts. Never guess, never answer from general knowledge, and leave a field out when the document does not settle it. " +
                "Fields:\n" +
                fields,
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[extract] form answers", res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The document could not be read. Try again.",
      502,
    );
  }
  const body = complete((await res.json()) as ToolReply);
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The document could not be read. Try again.", 502);
  const answers = (Array.isArray(input.answers) ? input.answers : [])
    .slice(0, 1000)
    .map((a: Record<string, unknown>) => ({
      key: String(a.key ?? ""),
      value: a.value,
      quote: typeof a.quote === "string" ? a.quote.slice(0, 300) : null,
    }));
  return { documentType: String(input.document_type ?? "").slice(0, 120), answers };
}

/** What AI reads from a purchasing procedure: which kinds of suppliers, and which documents are asked of them. */
export interface ProcedureProposal {
  supplier_types: { name: string; kind: "goods" | "service"; description: string | null }[];
  document_types: {
    name: string;
    scope: "supplier" | "article";
    supplier_types: string[];
    validity_months: number | null;
    required: boolean;
    is_certificate: boolean;
    description: string | null;
  }[];
}

/**
 * Reads a purchasing procedure (supplier selection and assessment): the kinds of suppliers it names and the
 * documents it asks of each. A proposal; QA chooses what to add to its own set.
 */
export async function readProcedure(args: {
  name: string;
  mime: string | null;
  data: Buffer;
}): Promise<{ documentType: string; matches: boolean; proposal: ProcedureProposal }> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const doc = await documentBlock(args.name, args.mime, args.data);
  const nullable = (type: string) => ({ type: [type, "null"] });
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 12000,
      tools: [
        {
          name: "report_procedure",
          description: "Report the kinds of suppliers and the documents asked of them.",
          input_schema: {
            type: "object",
            properties: {
              document_type: { type: "string" },
              matches: {
                type: "boolean",
                description: "True when the document is a purchasing or supplier assessment procedure.",
              },
              supplier_types: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: {
                      type: "string",
                      description: "As written, e.g. 'Grondstoffen' or 'Dienst: laboratorium'.",
                    },
                    kind: { type: "string", enum: ["goods", "service"] },
                    description: nullable("string"),
                  },
                  required: ["name", "kind"],
                },
              },
              document_types: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string", description: "The document as written." },
                    scope: {
                      type: "string",
                      enum: ["supplier", "article"],
                      description: "Asked per supplier or per article/product.",
                    },
                    supplier_types: {
                      type: "array",
                      items: { type: "string" },
                      description: "Names of the supplier kinds above.",
                    },
                    validity_months: {
                      ...nullable("integer"),
                      description: "Only when the procedure gives a period.",
                    },
                    required: { type: "boolean" },
                    is_certificate: {
                      type: "boolean",
                      description: "A certificate with its own expiry date (BRCGS, IFS, FSSC...).",
                    },
                    description: nullable("string"),
                  },
                  required: ["name", "scope", "supplier_types", "required", "is_certificate"],
                },
              },
            },
            required: ["document_type", "matches", "supplier_types", "document_types"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "report_procedure" },
      messages: [
        {
          role: "user",
          content: [
            doc,
            {
              type: "text",
              text:
                "This should be the purchasing procedure of a food business: how suppliers are selected and assessed. " +
                "List every kind of supplier it distinguishes, and every document it asks of suppliers, with the kinds it applies to. " +
                "Keep the wording of the document. Do not add kinds or documents the document does not name.",
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[extract] procedure", res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The document could not be read. Try again.",
      502,
    );
  }
  const body = complete((await res.json()) as ToolReply);
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The document could not be read. Try again.", 502);
  const str = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  const types = (Array.isArray(input.supplier_types) ? input.supplier_types : [])
    .slice(0, 100)
    .flatMap((t: Record<string, unknown>) => {
      const name = str(t.name, 120);
      return name
        ? [
            {
              name,
              kind: t.kind === "service" ? ("service" as const) : ("goods" as const),
              description: str(t.description, 500),
            },
          ]
        : [];
    });
  const docs = (Array.isArray(input.document_types) ? input.document_types : [])
    .slice(0, 300)
    .flatMap((d: Record<string, unknown>) => {
      const name = str(d.name, 200);
      const months =
        typeof d.validity_months === "number" && d.validity_months >= 1 && d.validity_months <= 120
          ? Math.round(d.validity_months)
          : null;
      return name
        ? [
            {
              name,
              scope: d.scope === "article" ? ("article" as const) : ("supplier" as const),
              supplier_types: (Array.isArray(d.supplier_types) ? d.supplier_types : [])
                .filter((x): x is string => typeof x === "string")
                .slice(0, 50),
              validity_months: months,
              required: d.required !== false,
              is_certificate: d.is_certificate === true,
              description: str(d.description, 1000),
            },
          ]
        : [];
    });
  return {
    documentType: String(input.document_type ?? "").slice(0, 120),
    matches: input.matches === true,
    proposal: { supplier_types: types, document_types: docs },
  };
}

/**
 * Quick start in the supplier portal: what several existing documents and the website already settle for one or
 * more forms (company details, supplier specification). Field keys are "<form>|<field>". Nothing is saved here.
 */
export async function readQuickStart(args: {
  documents: { name: string; mime: string | null; data: Buffer }[];
  websiteText: string;
  forms: {
    key: string;
    title: string;
    targets: { key: string; label: string; type: string; options?: string[] }[];
  }[];
}): Promise<{ form: string; key: string; value: unknown; quote: string | null; source: string | null }[]> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const total = args.documents.reduce((n, d) => n + d.data.length, 0);
  if (total > 24 * 1024 * 1024)
    throw new ExtractError("Together the files are larger than 24 MB. Choose fewer files.", 413);
  const blocks: Block[] = [];
  for (const [i, d] of args.documents.entries()) {
    blocks.push({ type: "text", text: `Document ${i + 1}: ${d.name}` });
    blocks.push(await documentBlock(d.name, d.mime, d.data));
  }
  if (args.websiteText)
    blocks.push({ type: "text", text: `Text of the company website:\n${args.websiteText}` });
  const fields = args.forms
    .flatMap((f) =>
      f.targets.map(
        (t) =>
          `- ${f.key}|${t.key} (${t.type}): [${f.title}] ${t.label}${t.options ? ` | options: ${t.options.join(" / ")}` : ""}`,
      ),
    )
    .join("\n");
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 12000,
      tools: [
        {
          name: "report_answers",
          description: "Report the form answers that the documents or the website state.",
          input_schema: {
            type: "object",
            properties: {
              answers: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    key: {
                      type: "string",
                      description: "A field key from the list, as written (form|field).",
                    },
                    value: {
                      description:
                        "For radio: exactly one of the options. For checks: an array of options. Dates as YYYY-MM-DD. Otherwise text as written.",
                    },
                    quote: {
                      type: ["string", "null"],
                      description: "The words this answer rests on, short.",
                    },
                    source: {
                      type: ["string", "null"],
                      description: "Where it was found: 'Document 2' or 'website'.",
                    },
                  },
                  required: ["key", "value"],
                },
              },
            },
            required: ["answers"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "report_answers" },
      messages: [
        {
          role: "user",
          content: [
            ...blocks,
            {
              type: "text",
              text:
                "A supplier of a food company fills in its company details and supplier specification. " +
                "Read the attached documents (certificates, statements, chamber of commerce extracts, earlier questionnaires, also for other customers) and the website text. " +
                "Report only answers these sources state clearly. A certificate counts only when it is valid on its face (scheme, scope and expiry date shown). " +
                "Use the exact option texts. Never guess, never answer from general knowledge, and leave a field out when the sources do not settle it. " +
                "Fields:\n" +
                fields,
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[extract] quick start", res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The documents could not be read. Try again.",
      502,
    );
  }
  const body = complete((await res.json()) as ToolReply);
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The documents could not be read. Try again.", 502);
  return (Array.isArray(input.answers) ? input.answers : [])
    .slice(0, 1500)
    .flatMap((a: Record<string, unknown>) => {
      const [form, ...rest] = String(a.key ?? "").split("|");
      const field = rest.join("|");
      if (!form || !field) return [];
      return [
        {
          form,
          key: field,
          value: a.value,
          quote: typeof a.quote === "string" ? a.quote.slice(0, 300) : null,
          source: typeof a.source === "string" ? a.source.slice(0, 60) : null,
        },
      ];
    });
}

export async function classifyDocument(args: {
  name: string;
  mime: string | null;
  data: Buffer;
  candidates: ClassifyCandidate[];
  locale: "en" | "nl";
}) {
  const doc = await documentBlock(args.name, args.mime, args.data);
  const input = await callTool(
    doc,
    buildClassifyPrompt(args.candidates, args.locale),
    "choose_form",
    "Choose the form this document should be processed with.",
    buildClassifySchema(args.candidates),
  );
  return cleanClassification(input, args.candidates);
}

const CERTIFICATE_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "boolean",
      description:
        "True when the document is a certificate or proof of participation in a chain assurance system.",
    },
    reason: { type: "string", description: "One short sentence: why it is or is not such a certificate." },
    system: { type: ["string", "null"], description: "Name of the system, for example Riskplaza or GMP+." },
    holder: { type: ["string", "null"], description: "Company the certificate was issued to." },
    scope: {
      type: ["string", "null"],
      description: "Scope as written: products, activities and site. Not summarised, not translated.",
    },
    valid_until: {
      type: ["string", "null"],
      description: "Expiry date as YYYY-MM-DD. Null when the document does not state one.",
    },
  },
  required: ["matches", "reason", "system", "holder", "scope", "valid_until"],
  additionalProperties: false,
};

/** The JSON of a structured answer. One that was cut off, declined or off-schema is refused. */
export function structuredFrom(body: {
  stop_reason?: string | null;
  content?: { type: string; text?: string }[];
}): Record<string, unknown> {
  complete(body);
  try {
    if (body.stop_reason !== "end_turn") throw new Error(String(body.stop_reason));
    const raw = JSON.parse(body.content?.find((c) => c.type === "text")?.text ?? "");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("no object");
    return raw;
  } catch {
    throw new ExtractError("The document could not be read. Try again.", 502);
  }
}

/** One document and a question, answered as JSON in the given schema (newer models refuse a forced tool call). */
export async function readStructured(
  doc: Record<string, unknown>,
  prompt: string,
  schema: unknown,
  what: string,
  opts: { maxTokens: number; effort?: "low" | "medium" | "high" },
): Promise<Record<string, unknown>> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: opts.maxTokens,
      output_config: {
        ...(opts.effort ? { effort: opts.effort } : {}),
        format: { type: "json_schema", schema },
      },
      messages: [{ role: "user", content: [doc, { type: "text", text: prompt }] }],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[extract] ${what}`, res.status, detail.slice(0, 500));
    throw new ExtractError(
      res.status === 429 || res.status === 529
        ? "The AI service is busy. Try again in a minute."
        : "The document could not be read. Try again.",
      502,
    );
  }
  return structuredFrom(await res.json());
}

/** Checks the model's answer: a date that is not a real date is left empty, so the supplier fills it in. */
export function chainCertificateFrom(raw: Record<string, unknown>): ChainCertificateRead {
  const str = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  const date = str(raw.valid_until, 10);
  const real =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
      ? new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date
      : false;
  const matches = raw.matches === true;
  return {
    matches,
    reason: str(raw.reason, 400) ?? "",
    system: matches ? str(raw.system, 120) : null,
    holder: matches ? str(raw.holder, 200) : null,
    scope: matches ? str(raw.scope, 2000) : null,
    valid_until: matches && real ? date : null,
  };
}

/** Reads the scope and expiry date from a chain assurance certificate (Riskplaza or another system). */
export async function readChainCertificate(args: {
  name: string;
  mime: string | null;
  data: Buffer;
}): Promise<ChainCertificateRead> {
  const doc = await documentBlock(args.name, args.mime, args.data);
  const prompt =
    "A supplier of a food company uploaded this document as its certificate of a chain assurance system " +
    "(in Dutch 'ketengarantiesysteem'), such as Riskplaza. Report what the document itself states. " +
    "valid_until is the expiry date (geldig tot, valid until, expires on), never the issue, audit or print date. " +
    "Dates in European documents are day-month-year. " +
    "Never guess and never answer from general knowledge: use null for what the document does not state.";
  return chainCertificateFrom(
    await readStructured(doc, prompt, CERTIFICATE_SCHEMA, "chain certificate", { maxTokens: 16000 }),
  );
}
