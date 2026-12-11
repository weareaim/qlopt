// Every form that can be filled in from a document, in one place.
// The generic upload offers these to the AI to pick from; each form reuses its own entry as its profile.
import * as React from "react";
import type { ClassifyCandidate, DocumentProfile } from "@/domain/ai-extract";
import { tr } from "@/lib/i18n";

export type AiForm =
  | "goods-in.delivery"
  | "lab.sample"
  | "equipment.new"
  | "equipment.calibration"
  | "complaints.new"
  | "holds.new"
  | "suppliers.new"
  | "suppliers.certificate"
  | "maintenance.new";

export interface AiFormEntry {
  label: () => string;
  /** Module key in organization.modules; the form is not offered when the module is switched off. */
  module?: string;
  /** Page that holds the form. With parent: a detail page, "$id" is the parent record. */
  to: string;
  /** The form belongs to an existing record, found from the document's reference. */
  parent?: "equipment" | "suppliers";
  profile: DocumentProfile;
}

export const AI_FORMS: Record<AiForm, AiFormEntry> = {
  "goods-in.delivery": {
    label: () => tr("Delivery"),
    module: "receiving",
    to: "/goods-in",
    profile: {
      entity:
        "an incoming delivery of raw materials or packaging: supplier, material, batch, date, quantity, unit and temperature",
      accepts: [
        "delivery note",
        "CMR or consignment note",
        "packing list",
        "certificate of analysis",
        "goods receipt form",
      ],
    },
  },
  "lab.sample": {
    label: () => tr("Lab sample"),
    module: "lab",
    to: "/lab",
    profile: {
      entity:
        "a sample sent to a laboratory: product or sample point, sample type, batch, sampling date, laboratory and the specification it is judged by",
      accepts: ["laboratory analysis report", "sampling form", "sample submission form"],
    },
  },
  "equipment.new": {
    label: () => tr("New equipment"),
    module: "equipment",
    to: "/equipment",
    profile: {
      entity:
        "a new piece of measuring or production equipment: kind, name, location, tolerance, calibration interval and last calibration",
      accepts: [
        "equipment data sheet",
        "purchase invoice of equipment",
        "calibration certificate of equipment not yet registered",
      ],
    },
  },
  "equipment.calibration": {
    label: () => tr("Calibration"),
    module: "equipment",
    to: "/equipment/$id",
    parent: "equipment",
    profile: {
      entity:
        "a calibration of registered measuring equipment: date, certificate number, within tolerance or not",
      accepts: ["calibration certificate", "calibration report", "verification report"],
    },
  },
  "complaints.new": {
    label: () => tr("Complaint"),
    module: "complaints",
    to: "/complaints",
    profile: {
      entity:
        "a complaint from a customer, consumer or about a supplier: date received, who it is from, category, batch, product, customer and what was reported",
      accepts: [
        "complaint email",
        "complaint letter",
        "complaint form",
        "photo of a complaint product",
        "customer return note",
      ],
    },
  },
  "holds.new": {
    label: () => tr("Hold"),
    module: "holds",
    to: "/holds",
    profile: {
      entity: "a batch of product or material placed on hold: batch, product, quantity, location and reason",
      accepts: [
        "non-conformity report",
        "hold or quarantine label",
        "deviation report",
        "recall or withdrawal notice",
      ],
    },
  },
  "suppliers.new": {
    label: () => tr("New supplier"),
    module: "suppliers",
    to: "/suppliers",
    profile: {
      entity:
        "a new supplier: name, kind, materials supplied, country, quality contact email and specification validity",
      accepts: [
        "supplier questionnaire",
        "product specification",
        "supplier letter or quotation",
        "company profile",
      ],
    },
  },
  "suppliers.certificate": {
    label: () => tr("Supplier certificate"),
    module: "suppliers",
    to: "/suppliers/$id",
    parent: "suppliers",
    profile: {
      entity: "a food-safety or quality certificate of a registered supplier: scheme and valid-until date",
      accepts: [
        "IFS certificate",
        "BRCGS certificate",
        "FSSC 22000 certificate",
        "ISO certificate",
        "organic certificate",
      ],
    },
  },
  "maintenance.new": {
    label: () => tr("System maintenance"),
    to: "/maintenance",
    profile: {
      entity: "maintenance of the quality system: date, type of maintenance and notes",
      accepts: [
        "audit report",
        "management review minutes",
        "internal audit checklist",
        "system maintenance report",
      ],
    },
  },
};

export function candidates(modules: Record<string, boolean>): ClassifyCandidate[] {
  return (Object.entries(AI_FORMS) as [AiForm, AiFormEntry][])
    .filter(([, e]) => !e.module || modules[e.module] !== false)
    .map(([form, e]) => ({ form, entity: e.profile.entity, accepts: e.profile.accepts }));
}

// ---------- A document on its way to a form ----------
// The generic upload or a "process as" button sets it and navigates; the page opens its form,
// and that form's upload bar reads the already uploaded file.

export interface PendingDocument {
  form: AiForm;
  path: string;
  fileName: string;
}

let pending: PendingDocument | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function sendToForm(doc: PendingDocument) {
  pending = doc;
  emit();
}

/** Takes the pending document for this form, once. */
export function takePending(form: string): PendingDocument | null {
  if (pending?.form !== form) return null;
  const doc = pending;
  pending = null;
  emit();
  return doc;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Opens a page's form when a document is waiting for it. */
export function useOpenForDocument(form: AiForm, open: () => void) {
  const waiting = React.useSyncExternalStore(
    subscribe,
    () => pending?.form === form,
    () => false,
  );
  React.useEffect(() => {
    if (waiting) open();
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
}
