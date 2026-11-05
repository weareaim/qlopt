import type { LabResultValue, LimitParameter } from "@/domain/types";
import { T } from "./locale";

export type Parsed =
  | { kind: "absent" }
  | { kind: "present" }
  | { kind: "number"; value: number; qualifier: "<" | ">" | "=" }
  | { kind: "unknown" };

const ABSENT = /^(not detected|n\.?d\.?|absent|negative|neg\.?|niet aangetoond)$/i;
const PRESENT = /^(detected|present|positive|pos\.?|aangetoond)$/i;

/** Parses lab notations: "<10", "> 300", "4.2x10^3", "1,5 x 10^4", "1.2E3", "12,000", "not detected". */
export function parseLabValue(raw: string): Parsed {
  const s = raw.trim();
  if (!s) return { kind: "unknown" };
  if (ABSENT.test(s)) return { kind: "absent" };
  if (PRESENT.test(s)) return { kind: "present" };
  let qualifier: "<" | ">" | "=" = "=";
  let body = s;
  if (body.startsWith("<") || body.startsWith(">")) {
    qualifier = body[0] as "<" | ">";
    body = body.slice(1).trim();
  }
  body = body.replace(/\s+/g, "");
  const sci = /^(\d+(?:[.,]\d+)?)(?:x|×|\*)10\^?(-?\d+)$/i.exec(body);
  if (sci) {
    const mant = Number(sci[1].replace(",", "."));
    return { kind: "number", value: mant * 10 ** Number(sci[2]), qualifier };
  }
  const e = /^(\d+(?:\.\d+)?)e(-?\d+)$/i.exec(body);
  if (e) return { kind: "number", value: Number(e[1]) * 10 ** Number(e[2]), qualifier };
  // Thousands separators: "12,000" or "12.000" (three digits after the separator)
  if (/^\d{1,3}([.,]\d{3})+$/.test(body))
    return { kind: "number", value: Number(body.replace(/[.,]/g, "")), qualifier };
  const plain = Number(body.replace(",", "."));
  if (Number.isFinite(plain)) return { kind: "number", value: plain, qualifier };
  return { kind: "unknown" };
}

export type Verdict = "pass" | "fail" | "unknown";

export function evaluateParameter(value: string, limit: LimitParameter): Verdict {
  const p = parseLabValue(value);
  if (limit.absent) {
    if (p.kind === "absent") return "pass";
    if (p.kind === "present") return "fail";
    if (p.kind === "number") return p.qualifier === "<" || p.value === 0 ? "pass" : "fail";
    return "unknown";
  }
  if (p.kind === "absent") return "pass";
  if (p.kind !== "number") return "unknown";
  if (limit.max !== null) {
    // "<10" with a max of 10 passes; ">300" with a max of 100 fails; ">50" with a max of 100 is unknown.
    if (p.qualifier === "<" && p.value <= limit.max) return "pass";
    if (p.qualifier === ">" && p.value >= limit.max) return "fail";
    if (p.qualifier === ">") return "unknown";
    if (p.value > limit.max) return "fail";
  }
  if (limit.min !== null) {
    if (p.qualifier === "<" && p.value <= limit.min) return "fail";
    if (p.qualifier === "=" && p.value < limit.min) return "fail";
  }
  return "pass";
}

export interface ParameterCheck {
  parameter: string;
  value: string;
  limit: LimitParameter | null;
  verdict: Verdict;
}

export function evaluateResults(results: LabResultValue[], limits: LimitParameter[]): ParameterCheck[] {
  return results.map((r) => {
    const limit = limits.find((l) => l.parameter.toLowerCase() === r.parameter.toLowerCase()) ?? null;
    return {
      parameter: r.parameter,
      value: r.value,
      limit,
      verdict: limit ? evaluateParameter(r.value, limit) : "unknown",
    };
  });
}

export function overallVerdict(checks: ParameterCheck[]): Verdict {
  if (checks.some((c) => c.verdict === "fail")) return "fail";
  if (checks.length && checks.every((c) => c.verdict === "pass")) return "pass";
  return "unknown";
}

/** `t` translates; the UI passes tr (the viewer's language), the agent its own. */
export function describeLimit(l: LimitParameter, t: (en: string) => string = T): string {
  if (l.absent) return `${t("absent")} ${l.unit}`;
  const parts: string[] = [];
  if (l.min !== null) parts.push(`≥ ${l.min}`);
  if (l.max !== null) parts.push(`≤ ${l.max}`);
  return `${parts.join(t(" and "))} ${l.unit}`.trim();
}
