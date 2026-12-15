// Claude API vanaf de server. Nooit in clientcode importeren.
// Sleutel in Cubli als ANTROPHIC_API (zoals in de app) of ANTHROPIC_API_KEY. Model via QLOPT_AI_MODEL.
export const AI_MODEL = process.env.QLOPT_AI_MODEL || "claude-sonnet-5-5";
const API_URL = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "") + "/v1/messages";

export function aiKey(): string | null {
  return process.env.ANTROPHIC_API || process.env.ANTHROPIC_API_KEY || null;
}

/** Eén afgedwongen tool-aanroep; geeft de invoer van de tool terug. */
export async function callTool(prompt: string, name: string, description: string, schema: unknown) {
  const key = aiKey();
  if (!key) throw new Error("AI is niet ingesteld op deze server.");
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 8000,
      tools: [{ name, description, input_schema: schema }],
      tool_choice: { type: "tool", name },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[ai] Claude API", res.status, detail.slice(0, 500));
    throw new Error(res.status === 429 || res.status === 529 ? "De AI is druk. Probeer het over een minuut opnieuw." : "De AI gaf geen antwoord.");
  }
  const body = (await res.json()) as { content?: { type: string; input?: Record<string, unknown> }[] };
  const input = body.content?.find((c) => c.type === "tool_use")?.input;
  if (!input) throw new Error("De AI gaf geen bruikbaar antwoord.");
  return input;
}
