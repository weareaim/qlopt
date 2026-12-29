// Data access of the supplier portal. On the server every call runs as the contact's own login and the
// chosen customer (src/server/portal.ts, RLS in 0017/0018); the demo reads the sample company.
// A login can be a contact for several customers: every call names the chosen contact (contactId).
import type { FormSlot, PortalChoice, PortalData, PortalSubmission, SubmitFormResult } from "@/server/portal";
import type { Repo } from "@/data/repo";
import type { ListeriaQuestion } from "@/domain/types";
import { studyArticles } from "@/domain/listeria";
import { MAX_FILE_BYTES } from "@/data/repo";
import { cleanAnswers, missingFields, withHidden, type FormData } from "@/domain/forms/engine";
import { COMPANY_FORM, STANDARD_FORMS, type ChainCertificateRead } from "@/domain/forms/standard";

export type { FormSlot, PortalChoice, PortalData, PortalSubmission, SubmitFormResult };

export interface PortalApi {
  choices(): Promise<PortalChoice[]>;
  load(contactId: string): Promise<PortalData | null>;
  upload(contactId: string, supplierId: string, file: File): Promise<string>;
  submit(contactId: string, s: PortalSubmission): Promise<{ error: string | null; version: number | null }>;
  fileUrl(contactId: string, path: string): Promise<string>;
  saveDraft(contactId: string, slot: FormSlot, data: FormData, step: number): Promise<void>;
  submitForm(contactId: string, slot: FormSlot, data: FormData): Promise<SubmitFormResult>;
  saveProfile(contactId: string, data: FormData): Promise<SubmitFormResult>;
  /** Quick start: AI proposals for the company details and the specification from documents and the website. */
  quickStart(contactId: string, paths: string[], website: string): Promise<QuickStartResult>;
  /** Answers one Listeria question for an article; null removes the answer. */
  answerListeria(
    contactId: string,
    articleId: string,
    key: ListeriaQuestion,
    value: boolean | null,
  ): Promise<void>;
  /** AI proposals for a form from an uploaded document; nothing is saved. */
  prefill(contactId: string, typeKey: string, path: string): Promise<PrefillResult>;
  /** Scope and expiry date from an uploaded chain assurance certificate; nothing is saved. */
  readCertificate(contactId: string, path: string): Promise<CertificateResult>;
}

export type CertificateResult = { error?: string; read?: ChainCertificateRead };

export type QuickStartResult = {
  error?: string;
  proposals?: {
    form: string;
    key: string;
    label: string;
    value: string | string[];
    quote: string | null;
    source: string | null;
  }[];
  specTypeKey?: string | null;
  websitePages?: number;
};

export type PrefillResult = {
  error?: string;
  proposals?: { key: string; value: string | string[]; quote: string | null }[];
};

export const serverPortal: PortalApi = {
  async choices() {
    const { getPortalChoices } = await import("@/data/server-fns");
    const { json } = await getPortalChoices();
    return JSON.parse(json) as PortalChoice[];
  },
  async load(contactId) {
    const { getPortalData } = await import("@/data/server-fns");
    const { json } = await getPortalData({ data: { contactId } });
    return JSON.parse(json) as PortalData | null;
  },
  async upload(contactId, supplierId, file) {
    if (file.size > MAX_FILE_BYTES) throw new Error("This file is larger than 25 MB.");
    const form = new FormData();
    form.set("folder", `supplier-documents/${supplierId}`);
    form.set("contact", contactId);
    form.set("file", file);
    const res = await fetch("/api/files", { method: "POST", body: form, credentials: "same-origin" });
    const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
    if (!res.ok || !body.path) throw new Error(body.error ?? "The file could not be saved. Try again.");
    return body.path;
  },
  async submit(contactId, s) {
    const { submitPortalDocument } = await import("@/data/server-fns");
    return submitPortalDocument({ data: { ...s, contactId } });
  },
  async fileUrl(contactId, path) {
    return `/api/files?path=${encodeURIComponent(path)}&contact=${encodeURIComponent(contactId)}`;
  },
  async saveDraft(contactId, slot, data, step) {
    const { savePortalDraft } = await import("@/data/server-fns");
    await savePortalDraft({ data: { contactId, ...slot, json: JSON.stringify(data), step } });
  },
  async submitForm(contactId, slot, data) {
    const { submitPortalForm } = await import("@/data/server-fns");
    return JSON.parse(
      (await submitPortalForm({ data: { contactId, ...slot, json: JSON.stringify(data) } })).json,
    );
  },
  async prefill(contactId, typeKey, path) {
    const res = await fetch("/api/form-prefill", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contact: contactId, path, type_key: typeKey }),
    });
    return (await res
      .json()
      .catch(() => ({ error: "The document could not be read. Try again." }))) as PrefillResult;
  },
  async readCertificate(contactId, path) {
    const res = await fetch("/api/chain-certificate", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contact: contactId, path }),
    });
    return (await res
      .json()
      .catch(() => ({ error: "The document could not be read. Try again." }))) as CertificateResult;
  },
  async quickStart(contactId, paths, website) {
    const res = await fetch("/api/portal-quickstart", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contact: contactId, paths, website: website || undefined }),
    });
    return (await res
      .json()
      .catch(() => ({ error: "The documents could not be read. Try again." }))) as QuickStartResult;
  },
  async answerListeria(contactId, articleId, key, value) {
    const { answerPortalListeria } = await import("@/data/server-fns");
    await answerPortalListeria({ data: { contactId, articleId, key, value } });
  },
  async saveProfile(contactId, data) {
    const { savePortalProfile } = await import("@/data/server-fns");
    return JSON.parse((await savePortalProfile({ data: { contactId, json: JSON.stringify(data) } })).json);
  },
};

/** The demo: a login of a sample supplier, stored in this browser like the rest of the demo. */
export function demoPortal(repo: Repo, userId: string): PortalApi {
  const contact = async (contactId: string) => {
    const c = await repo.get("supplier_contacts", contactId);
    return c && c.active && c.user_id === userId ? c : null;
  };
  return {
    async choices() {
      const [contacts, orgs, suppliers] = await Promise.all([
        repo.list("supplier_contacts"),
        repo.list("organizations"),
        repo.list("suppliers"),
      ]);
      return contacts
        .filter((c) => c.active && c.user_id === userId)
        .map((c) => ({
          contact_id: c.id,
          organization_id: c.organization_id,
          organization_name: orgs.find((o) => o.id === c.organization_id)?.name ?? orgs[0]?.name ?? "",
          supplier_id: c.supplier_id,
          supplier_name: suppliers.find((s) => s.id === c.supplier_id)?.name ?? "",
        }))
        .sort((a, b) =>
          (a.organization_name + a.supplier_name).localeCompare(b.organization_name + b.supplier_name),
        );
    },
    async load(contactId) {
      const c = await contact(contactId);
      if (!c) return null;
      return portalDataOf(repo, c.supplier_id, {
        id: c.id,
        full_name: c.full_name,
        email: c.email,
        locale: c.locale,
      });
    },
    upload(_contactId, supplierId, file) {
      return repo.uploadFile(`supplier-documents/${supplierId}`, file);
    },
    async answerListeria(contactId, articleId, key, value) {
      const c = await contact(contactId);
      const article = await repo.get("supplier_articles", articleId);
      if (!c || !article || article.supplier_id !== c.supplier_id) throw new Error("No access");
      if (article.listeria_outcome)
        throw new Error("The customer has decided; contact them to change an answer.");
      const row = (await repo.list("listeria_answers")).find(
        (l) => l.article_id === articleId && l.question_key === key,
      );
      const actor = { id: null, name: `${c.full_name} (supplier)`, kind: "user" as const };
      if (value === null) {
        if (row) await repo.remove("listeria_answers", row.id, actor);
      } else if (row) await repo.update("listeria_answers", row.id, { value, source: "supplier" }, actor);
      else
        await repo.insert(
          "listeria_answers",
          { article_id: articleId, question_key: key, value, source: "supplier" },
          actor,
        );
    },
    async submit(contactId, s) {
      const c = await contact(contactId);
      if (!c) return { error: "No access", version: null };
      const prev = (await repo.list("supplier_documents")).filter(
        (d) =>
          d.supplier_id === c.supplier_id &&
          d.type_key === s.type_key &&
          (d.article_id ?? null) === s.article_id,
      );
      const version = Math.max(0, ...prev.map((d) => d.version)) + 1;
      // The database does this itself; the demo has none.
      await repo.insert(
        "supplier_documents",
        {
          ...s,
          supplier_id: c.supplier_id,
          version,
          status: "submitted",
          uploaded_via: "supplier",
          uploaded_by: c.full_name,
        } as never,
        { id: null, name: `${c.full_name} (supplier)`, kind: "user" },
      );
      return { error: null, version };
    },
    fileUrl(_contactId, path) {
      return repo.fileUrl(path);
    },
    async saveDraft(contactId, slot, data, step) {
      const c = await contact(contactId);
      if (!c) throw new Error("No access");
      const found = (await repo.list("form_drafts")).find(
        (d) =>
          d.supplier_id === c.supplier_id &&
          d.type_key === slot.type_key &&
          (d.article_id ?? null) === slot.article_id,
      );
      const actor = { id: null, name: `${c.full_name} (supplier)`, kind: "user" as const };
      if (found) await repo.update("form_drafts", found.id, { data, step, updated_by: c.full_name }, actor);
      else
        await repo.insert(
          "form_drafts",
          { supplier_id: c.supplier_id, ...slot, data, step, updated_by: c.full_name } as never,
          actor,
        );
    },
    async submitForm(contactId, slot, data) {
      const c = await contact(contactId);
      const d = c ? await this.load(contactId) : null;
      if (!c || !d) return { error: "No access" };
      const type = d.types.find((t) => t.key === slot.type_key);
      const standard = type?.form ? STANDARD_FORMS[type.form] : undefined;
      if (!standard) return { error: "This document cannot be filled in online." };
      const form = withHidden(standard, d.formSettings[standard.key]);
      const missing = missingFields(form, data, d.hazards);
      if (missing.length) return { error: "Not everything is filled in yet.", missing };
      const prev = d.documents.filter(
        (x) => x.type_key === slot.type_key && (x.article_id ?? null) === slot.article_id,
      );
      const version = Math.max(0, ...prev.map((x) => x.version)) + 1;
      const actor = { id: null, name: `${c.full_name} (supplier)`, kind: "user" as const };
      await repo.insert(
        "supplier_documents",
        {
          supplier_id: c.supplier_id,
          ...slot,
          version,
          status: "submitted",
          uploaded_via: "supplier",
          uploaded_by: c.full_name,
          form_data: {
            ...cleanAnswers(form, data),
            _form: form.key,
            _signed_by: c.full_name,
            _signed_at: new Date().toISOString(),
          },
        } as never,
        actor,
      );
      const draft = d.drafts.find(
        (x) => x.type_key === slot.type_key && (x.article_id ?? null) === slot.article_id,
      );
      const row =
        draft &&
        (await repo.list("form_drafts")).find(
          (x) =>
            x.supplier_id === c.supplier_id &&
            x.type_key === slot.type_key &&
            (x.article_id ?? null) === slot.article_id,
        );
      if (row) await repo.remove("form_drafts", row.id, actor);
      return { error: null, version };
    },
    async prefill() {
      return { error: "Reading documents with AI is not available in the demo." };
    },
    async readCertificate() {
      return { error: "Reading documents with AI is not available in the demo." };
    },
    async saveProfile(contactId, data) {
      const c = await contact(contactId);
      if (!c) return { error: "No access" };
      const missing = missingFields(COMPANY_FORM, data);
      if (missing.length) return { error: "Not everything is filled in yet.", missing };
      await repo.update(
        "suppliers",
        c.supplier_id,
        { profile: cleanAnswers(COMPANY_FORM, data) },
        { id: null, name: `${c.full_name} (supplier)`, kind: "user" },
      );
      const draft = (await repo.list("form_drafts")).find(
        (d) => d.supplier_id === c.supplier_id && d.type_key === "_company",
      );
      if (draft) await repo.remove("form_drafts", draft.id, { id: null, name: c.full_name, kind: "user" });
      return { error: null };
    },
    async quickStart() {
      return { error: "Reading documents with AI is not available in the demo." };
    },
  };
}

/**
 * What the portal shows for one supplier, from data the reader may see: the demo's sample login, and the preview
 * QA opens from the supplier page (src/modules/portal/preview.tsx).
 */
export async function portalDataOf(
  repo: Repo,
  supplierId: string,
  contact: PortalData["contact"],
): Promise<PortalData | null> {
  const [orgs, supplier, supplierTypes, types, articles, documents] = await Promise.all([
    repo.list("organizations"),
    repo.get("suppliers", supplierId),
    repo.list("supplier_types"),
    repo.list("supplier_document_types"),
    repo.list("supplier_articles"),
    repo.list("supplier_documents"),
  ]);
  if (!supplier) return null;
  const [groups, links, hazards, drafts, settings, listeria] = await Promise.all([
    repo.list("product_groups"),
    repo.list("supplier_product_groups"),
    repo.list("hazards"),
    repo.list("form_drafts"),
    repo.list("form_settings"),
    repo.list("listeria_answers"),
  ]);
  const own = articles.filter((a) => a.supplier_id === supplier.id).map((a) => a.id);
  const liveGroups = groups.filter((g) => !g.archived_at).sort((a, b) => a.code.localeCompare(b.code));
  return {
    productGroups: liveGroups.map((g) => ({ id: g.id, code: g.code, name: g.name })),
    linkedGroups: links.filter((l) => l.supplier_id === supplier.id).map((l) => l.product_group_id),
    hazards: hazards
      .filter((h) => !h.archived_at && h.relevant && h.control !== "own_process")
      .flatMap((h) => {
        const g = liveGroups.find((x) => x.id === h.product_group_id);
        return g ? [{ id: h.id, group: g.id, groupName: g.name, name: h.name }] : [];
      }),
    drafts: drafts.filter((d) => d.supplier_id === supplier.id),
    formSettings: Object.fromEntries(settings.map((x) => [x.form_key, x.hidden])),
    studyFor: studyArticles(
      articles.filter((a) => a.supplier_id === supplier.id),
      listeria,
    ),
    listeria: listeria.filter((l) => own.includes(l.article_id)),
    contact,
    organization: { name: orgs[0]?.name ?? "" },
    supplier: {
      id: supplier.id,
      name: supplier.name,
      supplier_types: supplier.supplier_types,
      status: supplier.status,
      inactive: supplier.inactive,
      profile: supplier.profile,
    },
    supplierTypeNames: supplierTypes
      .filter((t) => supplier.supplier_types?.includes(t.key))
      .sort((a, b) => a.sort - b.sort)
      .map((t) => t.name),
    types,
    // As the server sends it: without pH, aw and the reviewer's own notes.
    articles: articles
      .filter((a) => a.supplier_id === supplier.id)
      .map((a) => ({ ...a, ph: null, aw: null, listeria_decided_by: null })),
    documents: documents
      .filter((d) => d.supplier_id === supplier.id)
      .map((d) => ({ ...d, reviewed_by: null, note: null }) as typeof d),
  };
}
