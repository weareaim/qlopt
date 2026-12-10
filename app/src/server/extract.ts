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
  const body = (await res.json()) as { content?: { type: string; input?: Record<string, unknown> }[] };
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
