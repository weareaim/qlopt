// Data access of the supplier portal. On the server every call runs as the contact's own login and the
// chosen customer (src/server/portal.ts, RLS in 0017/0018); the demo reads the sample company.
// A login can be a contact for several customers: every call names the chosen contact (contactId).
import type { PortalChoice, PortalData, PortalSubmission } from "@/server/portal";
import type { Repo } from "@/data/repo";
import { MAX_FILE_BYTES } from "@/data/repo";

export type { PortalChoice, PortalData, PortalSubmission };

export interface PortalApi {
  choices(): Promise<PortalChoice[]>;
  load(contactId: string): Promise<PortalData | null>;
  upload(contactId: string, supplierId: string, file: File): Promise<string>;
  submit(contactId: string, s: PortalSubmission): Promise<{ error: string | null; version: number | null }>;
  fileUrl(contactId: string, path: string): Promise<string>;
}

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
      const [orgs, supplier, supplierTypes, types, articles, documents] = await Promise.all([
        repo.list("organizations"),
        repo.get("suppliers", c.supplier_id),
        repo.list("supplier_types"),
        repo.list("supplier_document_types"),
        repo.list("supplier_articles"),
        repo.list("supplier_documents"),
      ]);
      if (!supplier) return null;
      return {
        contact: { id: c.id, full_name: c.full_name, email: c.email, locale: c.locale },
        organization: { name: orgs[0]?.name ?? "" },
        supplier: {
          id: supplier.id,
          name: supplier.name,
          supplier_type: supplier.supplier_type,
          status: supplier.status,
          inactive: supplier.inactive,
        },
        supplierTypeName: supplierTypes.find((t) => t.key === supplier.supplier_type)?.name ?? null,
        types,
        articles: articles.filter((a) => a.supplier_id === supplier.id),
        documents: documents.filter((d) => d.supplier_id === supplier.id),
      };
    },
    upload(_contactId, supplierId, file) {
      return repo.uploadFile(`supplier-documents/${supplierId}`, file);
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
  };
}
