// Smart input: suggestions from earlier records and lookups that fill in related fields.
import * as React from "react";
import { useRows, useSuggestions } from "./data";

export const useProductSuggestions = () =>
  useSuggestions(
    ["complaints", "product"],
    ["lab_results", "product"],
    ["holds", "item"],
    ["measurements", "product"],
  );

export const useMaterialSuggestions = () =>
  useSuggestions(["deliveries", "material"], ["suppliers", "materials"], ["holds", "item"]);

export const useBatchSuggestions = () =>
  useSuggestions(
    ["measurements", "batch"],
    ["lab_results", "batch"],
    ["deliveries", "batch"],
    ["holds", "batch"],
    ["complaints", "batch"],
  );

export const useLocationSuggestions = () => useSuggestions(["holds", "location"], ["equipment", "location"]);
export const useUnitSuggestions = () => useSuggestions(["holds", "unit"], ["deliveries", "unit"]);

export interface BatchInfo {
  item: string;
  kind: "finished" | "raw_material";
  quantity?: number | null;
  unit?: string | null;
}

/** What is known about a batch number: the product or material it belongs to. */
export function useBatchLookup() {
  const deliveries = useRows("deliveries").data ?? [];
  const lab = useRows("lab_results").data ?? [];
  const measurements = useRows("measurements").data ?? [];
  const complaints = useRows("complaints").data ?? [];
  return React.useCallback(
    (batch: unknown): BatchInfo | null => {
      const b = typeof batch === "string" ? batch.trim().toLowerCase() : "";
      if (!b) return null;
      const d = deliveries.find((x) => x.batch?.toLowerCase() === b);
      if (d) return { item: d.material, kind: "raw_material", quantity: d.quantity, unit: d.unit };
      const m = measurements.find((x) => x.batch?.toLowerCase() === b && x.product);
      if (m?.product) return { item: m.product, kind: "finished" };
      const l = lab.find((x) => x.batch?.toLowerCase() === b);
      if (l) return { item: l.product, kind: l.sample_type === "Raw material" ? "raw_material" : "finished" };
      const c = complaints.find((x) => x.batch?.toLowerCase() === b);
      if (c) return { item: c.product, kind: "finished" };
      return null;
    },
    [deliveries, lab, measurements, complaints],
  );
}

/** Today plus a number of days, as YYYY-MM-DD in local time. */
export function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Same date a number of months later. */
export function addMonthsIso(date: string, months: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** Next free code in a series such as "CCP 4" or "TH-03". */
export function nextInSeries(prefix: string, separator: string, codes: string[], pad = 0): string {
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${esc}\\s*${separator.trim() ? `\\${separator.trim()}` : ""}\\s*(\\d+)$`, "i");
  const max = codes.reduce((m, c) => {
    const hit = re.exec(c.trim());
    return hit ? Math.max(m, Number(hit[1])) : m;
  }, 0);
  return `${prefix}${separator}${String(max + 1).padStart(pad, "0")}`;
}

/** Short code prefix for a kind of equipment: "Thermometer" gives TH, "Metal detector" MD. */
export function equipmentPrefix(kind: string): string {
  const words = kind
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "EQ";
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return words[0].slice(0, 2).toUpperCase();
}
