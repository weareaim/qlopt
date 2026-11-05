import type { Certificate, Delivery, Supplier } from "@/domain/types";
import type { Tone } from "@/components/ui/status";
import { daysFromToday } from "@/lib/format";

export const CERT_WARN_DAYS = 45;

/** Days until a certificate expires, negative when expired. */
export function certDays(c: Certificate) {
  return daysFromToday(c.valid_until);
}

export function certState(c: Certificate): { label: string; tone: Tone } {
  const d = certDays(c);
  if (d < 0) return { label: "Expired", tone: "bad" };
  if (d <= CERT_WARN_DAYS) return { label: "Expires soon", tone: "warn" };
  return { label: "Valid", tone: "good" };
}

export function certSentence(c: Certificate) {
  const d = certDays(c);
  if (d < 0) return `${c.scheme} expired`;
  if (d === 0) return `${c.scheme} expires today`;
  if (d === 1) return `${c.scheme} expires tomorrow`;
  return `${c.scheme} expires in ${d} days`;
}

/** The certificate that needs attention first, if any is expired or within the warning window. */
export function certHint(s: Supplier): { text: string; tone: Tone } | null {
  const urgent = [...(s.certificates ?? [])]
    .filter((c) => certDays(c) <= CERT_WARN_DAYS)
    .sort((a, b) => a.valid_until.localeCompare(b.valid_until))[0];
  if (!urgent) return null;
  return { text: certSentence(urgent), tone: certDays(urgent) < 0 ? "bad" : "warn" };
}

export function scoreCategory(score: number | null | undefined) {
  if (score === null || score === undefined) return null;
  if (score >= 38) return "A";
  if (score >= 34) return "B";
  if (score >= 30) return "C";
  return "D";
}

export const RISK_LABEL: Record<Supplier["risk"], string> = {
  low: "Low risk",
  medium: "Medium risk",
  high: "High risk",
};

export interface DeliveryCheck {
  key: string;
  ok: boolean;
  text: string;
}

/** The checks goods in runs before accepting a delivery. */
export function deliveryChecks(
  supplier: Supplier | null | undefined,
  d: Pick<Delivery, "received_on" | "certificate_received">,
): DeliveryCheck[] {
  if (!supplier) return [{ key: "supplier", ok: false, text: "Supplier not found" }];
  const on = d.received_on;
  const valid = (supplier.certificates ?? []).filter((c) => c.valid_until >= on);
  const statusText =
    supplier.status === "approved"
      ? "Supplier approved"
      : supplier.status === "conditional"
        ? "Supplier approved under conditions"
        : "Supplier blocked";
  return [
    { key: "supplier", ok: supplier.status === "approved", text: statusText },
    {
      key: "certificate",
      ok: valid.length > 0,
      text: valid.length
        ? `${valid.map((c) => c.scheme).join(", ")} valid on the delivery date`
        : supplier.certificates?.length
          ? `No valid certificate on the delivery date, ${supplier.certificates.map((c) => c.scheme).join(", ")} expired`
          : "No certificate on file",
    },
    {
      key: "coa",
      ok: d.certificate_received,
      text: d.certificate_received ? "Certificate of analysis received" : "Certificate of analysis missing",
    },
  ];
}

export const DELIVERY_STATUS: Record<Delivery["status"], { label: string; tone: Tone }> = {
  accepted: { label: "Accepted", tone: "good" },
  on_hold: { label: "On hold", tone: "bad" },
  rejected: { label: "Rejected", tone: "neutral" },
};
