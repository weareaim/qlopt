// Vaste begrippen van de interne CRM. Puur: ook in tests en in de browser bruikbaar.
import type { Tone } from "@/components/ui/status";

export type Stage = "kans" | "offerte" | "deal" | "afgewezen";

export const STAGES: { key: Stage; label: string; tone: Tone; hint: string }[] = [
  { key: "kans", label: "Kans", tone: "neutral", hint: "Interesse, nog geen offerte" },
  { key: "offerte", label: "Offerte", tone: "warn", hint: "Offerte verstuurd" },
  { key: "deal", label: "Deal", tone: "good", hint: "Getekend" },
  { key: "afgewezen", label: "Afgewezen", tone: "bad", hint: "Met reden" },
];

export const stageOf = (key: string) => STAGES.find((s) => s.key === key) ?? STAGES[0];

/** Standaardbedrag eenmalig (prijzenpagina, 11 december 2026). */
export const DEFAULT_ONCE = 19750;

export const SOURCES = ["Netwerk MD", "Netwerk MV", "Netwerk JP", "Website", "Event", "Anders"];

export type User = { id: string; email: string; name: string; initials: string };

export type Company = {
  id: string;
  name: string;
  website: string | null;
  sector: string | null;
  city: string | null;
  source: string | null;
  owner_id: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CompanyRow = Company & {
  owner_initials: string | null;
  primary_contact: string | null;
  open_deals: number;
  open_value: number;
};

export type Contact = {
  id: string;
  company_id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  is_primary: boolean;
  notes: string | null;
};

export type Deal = {
  id: string;
  company_id: string;
  company_name: string;
  title: string;
  stage: Stage;
  amount_once: number | null;
  amount_monthly: number | null;
  expected_date: string | null;
  owner_id: string | null;
  owner_initials: string | null;
  lost_reason: string | null;
  position: number;
  stage_changed_at: string;
  created_at: string;
};

export type TimelineItem = {
  id: string;
  company_id: string;
  deal_id: string | null;
  user_id: string | null;
  user_initials: string | null;
  kind: "notitie" | "gebeurtenis";
  text: string;
  created_at: string;
};

export type StageTotal = { stage: Stage; count: number; once: number; monthly: number };

/** Aantal en bedragen per kolom van het bord. */
export function stageTotals(deals: Pick<Deal, "stage" | "amount_once" | "amount_monthly">[]): StageTotal[] {
  return STAGES.map(({ key }) => {
    const inStage = deals.filter((d) => d.stage === key);
    return {
      stage: key,
      count: inStage.length,
      once: inStage.reduce((sum, d) => sum + (d.amount_once ?? 0), 0),
      monthly: inStage.reduce((sum, d) => sum + (d.amount_monthly ?? 0), 0),
    };
  });
}

/** Positie tussen twee buren, zodat slepen maar één rij wijzigt. */
export function positionBetween(before: number | null, after: number | null): number {
  if (before == null && after == null) return 1000;
  if (before == null) return after! - 1000;
  if (after == null) return before + 1000;
  return (before + after) / 2;
}

const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export const formatEuro = (n: number | null | undefined) => (n == null ? "" : euro.format(n));

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Website zonder protocol tonen; met protocol linken. */
export function websiteHref(site: string): string {
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}
