// Sends one uploaded document to the Claude API and returns what it read, checked against the form.
// The key lives in Cubli as ANTROPHIC_API (ANTHROPIC_API_KEY also works). Model via QLOPT_AI_MODEL.
import {
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  buildPrompt,
  buildToolSchema,
  cleanValues,
  type DocumentProfile,
  type ExtractField,
  type ExtractedValue,
} from "@/domain/ai-extract";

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

export async function readDocument(args: {
  name: string;
  mime: string | null;
  data: Buffer;
  fields: ExtractField[];
  profile: DocumentProfile;
  locale: "en" | "nl";
  today: string;
}): Promise<ReadResult> {
  const key = aiKey();
  if (!key) throw new ExtractError("Reading documents with AI is not set up on this server.", 503);
  const doc = await documentBlock(args.name, args.mime, args.data);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 4000,
      tools: [
        {
          name: "report_document",
          description: "Report the document kind and the form values read from it.",
          input_schema: buildToolSchema(args.fields, args.profile),
        },
      ],
      tool_choice: { type: "tool", name: "report_document" },
      messages: [
        {
          role: "user",
          content: [
            doc,
            { type: "text", text: buildPrompt(args.fields, args.profile, args.locale, args.today) },
          ],
        },
      ],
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
  const body = (await res.json()) as { content?: { type: string; input?: Record<string, unknown> }[] };
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new ExtractError("The document could not be read. Try again.", 502);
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
  const body = (await res.json()) as { content?: { type: string; input?: Record<string, unknown> }[] };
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
