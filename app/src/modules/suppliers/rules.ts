import type { Certificate, Delivery, Supplier } from "@/domain/types";
import type { Tone } from "@/components/ui/status";
import { daysFromToday } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { stopsDelivery, type Dossier } from "@/domain/supplier-dossier";

export const CERT_WARN_DAYS = 45;

/** Days until a certificate expires, negative when expired. */
export function certDays(c: Certificate) {
  return daysFromToday(c.valid_until);
}

export function certState(c: Certificate): { label: string; tone: Tone } {
  const d = certDays(c);
  if (d < 0) return { label: tr("Expired"), tone: "bad" };
  if (d <= CERT_WARN_DAYS) return { label: tr("Expires soon"), tone: "warn" };
  return { label: tr("Valid"), tone: "good" };
}

export function certSentence(c: Certificate) {
  const d = certDays(c);
  if (d < 0) return tr("{scheme} expired", { scheme: c.scheme });
  if (d === 0) return tr("{scheme} expires today", { scheme: c.scheme });
  if (d === 1) return tr("{scheme} expires tomorrow", { scheme: c.scheme });
  return tr("{scheme} expires in {n} days", { scheme: c.scheme, n: d });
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
  get low() {
    return tr("Low risk");
  },
  get medium() {
    return tr("Medium risk");
  },
  get high() {
    return tr("High risk");
  },
};

export interface DeliveryCheck {
  key: string;
  ok: boolean;
  text: string;
}

/**
 * The checks goods in runs before accepting a delivery. With the supplier's dossier on the delivery date,
 * a "one of" alternative (such as a supplier audit instead of a certificate) also counts, and missing
 * required documents are reported.
 */
export function deliveryChecks(
  supplier: Supplier | null | undefined,
  d: Pick<Delivery, "received_on" | "certificate_received">,
  dossier?: Dossier,
): DeliveryCheck[] {
  if (!supplier) return [{ key: "supplier", ok: false, text: tr("Supplier not found") }];
  const on = d.received_on;
  const valid = (supplier.certificates ?? []).filter((c) => c.valid_until >= on);
  const provisional = supplier.status === "conditional" && Boolean(supplier.exception_reason);
  const statusText =
    supplier.status === "approved"
      ? tr("Supplier approved")
      : provisional
        ? tr("Supplier allowed provisionally")
        : supplier.status === "conditional"
          ? tr("Supplier approved under conditions")
          : tr("Supplier blocked");
  const certSlots = dossier?.supplierSlots.filter((s) => s.type.is_certificate) ?? [];
  const coveredBy = certSlots.find((s) => s.coveredBy)?.coveredBy ?? null;
  const certOk =
    valid.length > 0 || (dossier !== undefined && (certSlots.length === 0 || coveredBy !== null));
  const checks: DeliveryCheck[] = [
    { key: "supplier", ok: supplier.status === "approved" || provisional, text: statusText },
    {
      key: "certificate",
      ok: certOk,
      text: valid.length
        ? tr("{schemes} valid on the delivery date", { schemes: valid.map((c) => c.scheme).join(", ") })
        : coveredBy
          ? tr("No certificate needed: covered by {name}", { name: tr(coveredBy) })
          : dossier && certSlots.length === 0
            ? tr("No certificate asked of this type of supplier")
            : supplier.certificates?.length
              ? tr("No valid certificate on the delivery date, {schemes} expired", {
                  schemes: supplier.certificates.map((c) => c.scheme).join(", "),
                })
              : tr("No certificate on file"),
    },
  ];
  if (dossier) {
    // Certificates are checked above; expiring documents do not stop a delivery.
    const open = dossier.tasks.filter((t) => stopsDelivery(t) && !t.type.is_certificate);
    checks.push({
      key: "dossier",
      ok: open.length === 0,
      text: open.length
        ? tr("Documents missing or expired: {list}", { list: open.map((t) => tr(t.type.name)).join(", ") })
        : tr("Supplier documents complete on the delivery date"),
    });
  }
  checks.push({
    key: "coa",
    ok: d.certificate_received,
    text: d.certificate_received
      ? tr("Certificate of analysis received")
      : tr("Certificate of analysis missing"),
  });
  return checks;
}

export const DELIVERY_STATUS: Record<Delivery["status"], { label: string; tone: Tone }> = {
  accepted: {
    get label() {
      return tr("Accepted");
    },
    tone: "good",
  },
  on_hold: {
    get label() {
      return tr("On hold");
    },
    tone: "bad",
  },
  rejected: {
    get label() {
      return tr("Rejected");
    },
    tone: "neutral",
  },
};
