// Supplier portal on the server. Never import in client code.
// A contact signs in with its own login; every read and write runs as that login, so the portal
// policies in db/migrations/0017_supplier_portal.sql decide what it reaches (its own supplier only).
// Inviting and reminding run as system, after the caller's right has been checked as the caller.
import { asPortal, asSystem, asUser } from "./db";
import { buildDossier } from "@/domain/supplier-dossier";
import type {
  ListeriaAnswer,
  ListeriaQuestion,
  FormDraft,
  Supplier,
  SupplierArticle,
  SupplierDocument,
  SupplierDocumentType,
} from "@/domain/types";
import {
  cleanAnswers,
  missingFields,
  withHidden,
  type FormData,
  type HazardRow,
} from "@/domain/forms/engine";
import { COMPANY_FORM, STANDARD_FORMS } from "@/domain/forms/standard";
import { checkInBackground } from "./audit-report";
import { studyArticles } from "@/domain/listeria";
import { AUDIT_REPORT_TYPE } from "@/domain/audit-report";
import { NL } from "@/lib/i18n/nl";

export interface PortalData {
  contact: { id: string; full_name: string; email: string; locale: "nl" | "en" };
  organization: { name: string };
  supplier: Pick<Supplier, "id" | "name" | "supplier_types" | "status" | "inactive" | "profile">;
  supplierTypeNames: string[];
  types: SupplierDocumentType[];
  articles: SupplierArticle[];
  documents: SupplierDocument[];
  /** The customer's product groups (options in the specification) and those linked to this supplier. */
  productGroups: { id: string; code: string; name: string }[];
  linkedGroups: string[];
  /** Hazards to account for in the specification: relevant, controlled through the supplier. */
  hazards: HazardRow[];
  drafts: Pick<FormDraft, "type_key" | "article_id" | "data" | "step" | "updated_at" | "updated_by">[];
  /** Per form: the questions this customer does not ask. */
  formSettings: Record<string, string[]>;
  /** Answers to the Listeria decision tree for this supplier's articles. */
  listeria: Pick<ListeriaAnswer, "article_id" | "question_key" | "value" | "source">[];
  /** Articles that need a Listeria shelf-life study (worked out here: the supplier does not see pH and aw). */
  studyFor: string[];
}

export interface PortalChoice {
  contact_id: string;
  organization_id: string;
  organization_name: string;
  supplier_id: string;
  supplier_name: string;
}

/** The customers (and suppliers) a login works for in the portal. */
export async function portalChoices(userId: string): Promise<PortalChoice[]> {
  const rows = await asUser(userId, (tx) => tx`select * from public.portal_choices()`);
  return rows.map((r) => ({
    contact_id: r.contact_id,
    organization_id: r.organization_id,
    organization_name: r.organization_name,
    supplier_id: r.supplier_id,
    supplier_name: r.supplier_name,
  }));
}

/** The active contact, when it belongs to this login. */
export async function contactOf(userId: string, contactId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(contactId)) return null;
  const [c] = await asUser(
    userId,
    (tx) => tx`select id, organization_id, supplier_id, full_name, email, locale, accepted_at
      from public.supplier_contacts where id = ${contactId} and user_id = ${userId} and active`,
  );
  return c ?? null;
}

export async function portalData(userId: string, contactId: string): Promise<PortalData | null> {
  const c = await contactOf(userId, contactId);
  if (!c) return null;
  if (!c.accepted_at)
    await asSystem(
      (tx) =>
        tx`update public.supplier_contacts set accepted_at = now() where id = ${c.id} and accepted_at is null`,
    );
  return asPortal(userId, c.id, async (tx) => {
    const [org] = await tx`select name from public.organizations where id = ${c.organization_id}`;
    const [sup] = await tx`select id, name, supplier_types, status, inactive, profile from public.suppliers
      where id = ${c.supplier_id}`;
    if (!org || !sup) return null;
    const typeNames = await tx`select name from public.supplier_types
      where organization_id = ${c.organization_id} and key = any(${sup.supplier_types as string[]}) order by sort`;
    const types = await tx`select to_jsonb(t) as row from public.supplier_document_types t
      where t.organization_id = ${c.organization_id} order by t.sort`;
    const articles =
      await tx`select to_jsonb(a) - 'listeria_decided_by' as row from public.supplier_articles a
      where a.supplier_id = ${c.supplier_id} order by a.article_number`;
    const listeria =
      await tx`select l.article_id, l.question_key, l.value, l.source from public.listeria_answers l
      join public.supplier_articles a on a.id = l.article_id where a.supplier_id = ${c.supplier_id}`;
    // What the supplier needs to see of its documents; internal review details stay out.
    const documents =
      await tx`select to_jsonb(d) - 'reviewed_by' - 'note' as row from public.supplier_documents d
      where d.supplier_id = ${c.supplier_id} order by d.created_at`;
    const groups = await tx`select id, code, name from public.product_groups
      where organization_id = ${c.organization_id} and archived_at is null order by code`;
    const linked =
      await tx`select product_group_id from public.supplier_product_groups where supplier_id = ${c.supplier_id}`;
    const hazards =
      await tx`select h.id, h.product_group_id, h.name, g.name as group_name from public.hazards h
      join public.product_groups g on g.id = h.product_group_id
      where h.organization_id = ${c.organization_id} and h.archived_at is null and g.archived_at is null
        and h.relevant and h.control in ('supplier', 'both')
      order by g.code, h.name`;
    const drafts =
      await tx`select type_key, article_id, data, step, updated_at, updated_by from public.form_drafts
      where supplier_id = ${c.supplier_id}`;
    const settings =
      await tx`select form_key, hidden from public.form_settings where organization_id = ${c.organization_id}`;
    return {
      formSettings: Object.fromEntries(settings.map((x) => [x.form_key as string, x.hidden as string[]])),
      productGroups: groups.map((g) => ({
        id: g.id as string,
        code: g.code as string,
        name: g.name as string,
      })),
      linkedGroups: linked.map((l) => l.product_group_id as string),
      hazards: hazards.map((h) => ({
        id: h.id as string,
        group: h.product_group_id as string,
        groupName: h.group_name as string,
        name: h.name as string,
      })),
      drafts: drafts.map((d) => ({
        ...d,
        updated_at: new Date(d.updated_at as string).toISOString(),
      })) as PortalData["drafts"],
      contact: { id: c.id, full_name: c.full_name, email: c.email, locale: c.locale },
      organization: { name: org.name as string },
      supplier: sup as PortalData["supplier"],
      supplierTypeNames: typeNames.map((t) => t.name as string),
      types: types.map((r) => r.row) as SupplierDocumentType[],
      articles: articles.map((r) => ({ ...(r.row as SupplierArticle), ph: null, aw: null })),
      studyFor: studyArticles(
        articles.map((r) => r.row as SupplierArticle),
        listeria as unknown as PortalData["listeria"],
      ),
      documents: documents.map((r) => r.row) as SupplierDocument[],
      listeria: listeria.map((r) => ({ ...r })) as PortalData["listeria"],
    };
  });
}

/** The supplier answers one question of the Listeria decision tree for its article; null removes the answer. */
export async function portalAnswerListeria(
  userId: string,
  contactId: string,
  articleId: string,
  key: ListeriaQuestion,
  value: boolean | null,
): Promise<void> {
  const c = await contactOf(userId, contactId);
  if (!c) throw new Error("No access");
  await asPortal(userId, c.id, async (tx) => {
    if (value === null)
      await tx`delete from public.listeria_answers where article_id = ${articleId} and question_key = ${key}`;
    else
      await tx`insert into public.listeria_answers (organization_id, article_id, question_key, value)
        values (public.portal_org(), ${articleId}, ${key}, ${value})
        on conflict (article_id, question_key) do update set value = excluded.value`;
  });
}

export interface PortalSubmission {
  type_key: string;
  article_id: string | null;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size: number | null;
  valid_until: string | null;
  scheme: string | null;
  issuer: string | null;
  note: string | null;
}

/** A new version from the portal. The database sets the contact's name and "waits for review". */
export async function portalSubmit(userId: string, contactId: string, s: PortalSubmission): Promise<number> {
  const c = await contactOf(userId, contactId);
  if (!c) throw new Error("No access");
  // Only a file the contact uploaded into the own supplier's folder.
  if (!s.file_path.startsWith(`${c.organization_id}/supplier-documents/${c.supplier_id}/`))
    throw new Error("No access");
  const version = await asPortal(userId, c.id, async (tx) => {
    const [row] = await tx`insert into public.supplier_documents
        (organization_id, supplier_id, article_id, type_key, file_path, file_name, mime_type, size,
         valid_until, scheme, issuer, note, uploaded_via)
      values (${c.organization_id}, ${c.supplier_id}, ${s.article_id}, ${s.type_key}, ${s.file_path},
        ${s.file_name}, ${s.mime_type}, ${s.size}, ${s.valid_until}, ${s.scheme}, ${s.issuer}, ${s.note}, 'supplier')
      returning version`;
    return Number(row.version);
  });
  if (s.type_key === AUDIT_REPORT_TYPE)
    checkInBackground(c.supplier_id as string, { id: userId, name: `${c.full_name} (supplier)` });
  return version;
}

// ---------------------------------------------------------------------------
// Online forms
// ---------------------------------------------------------------------------

export interface FormSlot {
  type_key: string;
  article_id: string | null;
}

/** Keeps what was filled in so far (one draft per document and article). */
export async function portalSaveDraft(
  userId: string,
  contactId: string,
  slot: FormSlot,
  data: FormData,
  step: number,
): Promise<void> {
  const c = await contactOf(userId, contactId);
  if (!c) throw new Error("No access");
  await asPortal(userId, c.id, async (tx) => {
    const zero = "00000000-0000-0000-0000-000000000000";
    const [found] = await tx`select id from public.form_drafts where supplier_id = ${c.supplier_id}
      and type_key = ${slot.type_key} and coalesce(article_id, ${zero}::uuid) = coalesce(${slot.article_id}::uuid, ${zero}::uuid)`;
    if (found)
      await tx`update public.form_drafts set data = ${tx.json(data)}, step = ${step} where id = ${found.id}`;
    else
      await tx`insert into public.form_drafts (organization_id, supplier_id, type_key, article_id, data, step)
        values (${c.organization_id}, ${c.supplier_id}, ${slot.type_key}, ${slot.article_id}, ${tx.json(data)}, ${step})`;
  });
}

export type SubmitFormResult = {
  error: string | null;
  missing?: { step: number; label: string }[];
  version?: number;
};

/**
 * Submits a form: checked again on the server (the browser may be old or changed), hidden answers dropped,
 * then added as a document version that waits for review. The draft is removed.
 */
export async function portalSubmitForm(
  userId: string,
  contactId: string,
  slot: FormSlot,
  answers: FormData,
): Promise<SubmitFormResult> {
  const data = await portalData(userId, contactId);
  if (!data) throw new Error("No access");
  const type = data.types.find((t) => t.key === slot.type_key);
  const standard = type?.form ? STANDARD_FORMS[type.form] : undefined;
  if (!type || !standard) return { error: "This document cannot be filled in online." };
  const form = withHidden(standard, data.formSettings[standard.key]);
  if ((type.scope === "article") !== Boolean(slot.article_id))
    return { error: "This document cannot be filled in online." };
  if (slot.article_id && !data.articles.some((a) => a.id === slot.article_id))
    return { error: "This document cannot be filled in online." };
  const missing = missingFields(form, answers, data.hazards);
  if (missing.length) return { error: "Not everything is filled in yet.", missing };
  const clean = cleanAnswers(form, answers);
  // Files in the answers must be the supplier's own uploads.
  const c0 = await contactOf(userId, contactId);
  const folder = `${c0?.organization_id}/supplier-documents/${data.supplier.id}/`;
  for (const v of Object.values(clean))
    for (const x of Array.isArray(v) ? v : [v])
      if (typeof x === "string" && /^[0-9a-f-]{36}\//i.test(x) && !x.startsWith(folder))
        return { error: "This file belongs to another folder." };
  const formData = {
    ...clean,
    _form: form.key,
    _signed_by: data.contact.full_name,
    _signed_at: new Date().toISOString(),
  };
  const c = await contactOf(userId, contactId);
  const result = await asPortal(userId, c!.id, async (tx) => {
    const [row] = await tx`insert into public.supplier_documents
        (organization_id, supplier_id, article_id, type_key, form_data, uploaded_via)
      values (${c!.organization_id}, ${c!.supplier_id}, ${slot.article_id}, ${slot.type_key}, ${tx.json(formData)}, 'supplier')
      returning version`;
    const zero = "00000000-0000-0000-0000-000000000000";
    await tx`delete from public.form_drafts where supplier_id = ${c!.supplier_id} and type_key = ${slot.type_key}
      and coalesce(article_id, ${zero}::uuid) = coalesce(${slot.article_id}::uuid, ${zero}::uuid)`;
    return { error: null, version: Number(row.version) };
  });
  // The product groups may differ from those the audit report was checked against.
  if (form.key === "supplier_specification")
    checkInBackground(c!.supplier_id as string, { id: userId, name: `${c!.full_name} (supplier)` });
  return result;
}

/** Company and contact details of the supplier; only this part of the supplier changes. */
export async function portalSaveProfile(
  userId: string,
  contactId: string,
  answers: FormData,
): Promise<SubmitFormResult> {
  const c = await contactOf(userId, contactId);
  if (!c) throw new Error("No access");
  const missing = missingFields(COMPANY_FORM, answers);
  if (missing.length) return { error: "Not everything is filled in yet.", missing };
  const profile = cleanAnswers(COMPANY_FORM, answers);
  await asPortal(userId, c.id, async (tx) => {
    await tx`update public.suppliers set profile = ${tx.json(profile)} where id = ${c.supplier_id}`;
    // What quick start proposed is now in the details.
    await tx`delete from public.form_drafts where supplier_id = ${c.supplier_id} and type_key = '_company'`;
  });
  return { error: null };
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export const INVITE_DAYS = 7;

export type InviteError = "forbidden" | "not_found" | "inactive" | "email_is_staff" | "email_other_contact";

export function appBaseUrl(fallback?: string): string | null {
  const base = process.env.APP_URL || process.env.CUBLI_URL || fallback || "";
  return base ? base.replace(/\/+$/, "") : null;
}

/**
 * Invites a contact (again): links or creates its login and mails a link to choose a password.
 * The caller must be allowed to approve suppliers in the contact's organisation.
 */
export async function inviteContact(
  callerId: string,
  contactId: string,
  baseUrl: string,
): Promise<{ error: InviteError | null }> {
  const check = await asUser(callerId, async (tx) => {
    const [me] =
      await tx`select organization_id, full_name from public.people where user_id = ${callerId} and active`;
    if (!me) return { error: "forbidden" as const };
    const [{ allowed }] =
      await tx`select public.has_permission(${me.organization_id}, 'suppliers.approve') as allowed`;
    if (!allowed) return { error: "forbidden" as const };
    const [c] = await tx`select c.*, s.name as supplier_name, o.name as org_name
      from public.supplier_contacts c
      join public.suppliers s on s.id = c.supplier_id
      join public.organizations o on o.id = c.organization_id
      where c.id = ${contactId} and c.organization_id = ${me.organization_id}`;
    if (!c) return { error: "not_found" as const };
    if (!c.active) return { error: "inactive" as const };
    return { me, c };
  });
  if ("error" in check) return { error: check.error ?? "forbidden" };
  const { me, c } = check;
  const email = String(c.email);

  const linked = await asSystem(async (tx) => {
    let userId = (c.user_id as string | null) ?? null;
    if (!userId) {
      const [u] = await tx`select id from auth.users where email = ${email}`;
      if (u) {
        const [staff] = await tx`select 1 from public.people where user_id = ${u.id}`;
        if (staff) return { error: "email_is_staff" as const };
        // Already a contact elsewhere (another customer or supplier): the same login gets one more choice.
        const [same] =
          await tx`select 1 from public.supplier_contacts where user_id = ${u.id} and supplier_id = ${c.supplier_id}`;
        if (same) return { error: "email_other_contact" as const };
        userId = u.id as string;
      } else {
        const [n] = await tx`insert into auth.users (email) values (${email}) returning id`;
        userId = n.id as string;
      }
    }
    await tx`update public.supplier_contacts set user_id = ${userId}, invited_at = now(), invited_by = ${me.full_name}
      where id = ${c.id}`;
    const [u] =
      await tx`select password_hash is not null as has_password from auth.users where id = ${userId}`;
    return { userId, hasPassword: Boolean(u?.has_password) };
  });
  if ("error" in linked) return { error: linked.error ?? "forbidden" };

  const { sendMail, supplierInviteMail } = await import("./mail");
  // A login that already has a password signs in as usual and finds the new customer on the choice screen.
  let link = `${baseUrl}/`;
  if (!linked.hasPassword) {
    const auth = await import("./auth");
    const reset = await auth.createResetToken(email, INVITE_DAYS * 24 * 60);
    if (!reset) throw new Error("Login missing after linking");
    link = `${baseUrl}/?reset=${encodeURIComponent(reset.token)}&welcome=1`;
  }
  await sendMail(
    supplierInviteMail({
      existing: linked.hasPassword,
      to: email,
      name: String(c.full_name).split(" ")[0],
      organization: String(c.org_name),
      supplier: String(c.supplier_name),
      link,
      days: INVITE_DAYS,
      locale: String(c.locale),
    }),
  );
  return { error: null };
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

/** Days between two reminder mails to the same contact. */
export const REMINDER_DAYS = 14;

const nameIn = (locale: string, text: string) => (locale === "nl" ? (NL[text] ?? text) : text);

/**
 * Mails each linked contact whose dossier has documents to do, at most once every REMINDER_DAYS,
 * for organisations that turned reminders on (organizations.modules.supplier_reminders = true).
 */
export async function sendSupplierReminders(today: string): Promise<number> {
  const base = appBaseUrl();
  if (!base) {
    console.warn("[portal] APP_URL is not set: no supplier reminders sent");
    return 0;
  }
  const { sendMail, supplierReminderMail } = await import("./mail");
  let sent = 0;
  const orgs = await asSystem(
    (tx) =>
      tx`select id, name from public.organizations where coalesce(modules ->> 'supplier_reminders', '') = 'true'`,
  );
  for (const org of orgs) {
    const contacts = await asSystem(
      (tx) => tx`select c.id, c.full_name, c.email, c.locale, c.supplier_id from public.supplier_contacts c
        join public.suppliers s on s.id = c.supplier_id
        where c.organization_id = ${org.id} and c.active and c.user_id is not null
          and not coalesce(s.inactive, false) and s.status <> 'blocked'
          and (c.last_reminded_at is null or c.last_reminded_at < now() - make_interval(days => ${REMINDER_DAYS}))`,
    );
    if (!contacts.length) continue;
    const [types, suppliers, articles, documents, answers] = await asSystem(async (tx) => [
      (
        await tx`select to_jsonb(t) as row from public.supplier_document_types t where organization_id = ${org.id}`
      ).map((r) => r.row) as SupplierDocumentType[],
      (await tx`select to_jsonb(s) as row from public.suppliers s where organization_id = ${org.id}`).map(
        (r) => r.row,
      ) as Supplier[],
      (
        await tx`select to_jsonb(a) as row from public.supplier_articles a where organization_id = ${org.id}`
      ).map((r) => r.row) as SupplierArticle[],
      (
        await tx`select to_jsonb(d) as row from public.supplier_documents d where organization_id = ${org.id}`
      ).map((r) => r.row) as SupplierDocument[],
      (await tx`select article_id, question_key, value from public.listeria_answers
        where organization_id = ${org.id}`) as unknown as PortalData["listeria"],
    ]);
    const studyFor = studyArticles(articles, answers);
    for (const c of contacts) {
      const supplier = suppliers.find((s) => s.id === c.supplier_id);
      if (!supplier) continue;
      const dossier = buildDossier(supplier, types, articles, documents, today, studyFor);
      if (!dossier.tasks.length) continue;
      const locale = String(c.locale);
      const items = dossier.tasks.map(
        (t) =>
          nameIn(locale, t.type.name) + (t.article ? ` (${t.article.article_number} ${t.article.name})` : ""),
      );
      try {
        await sendMail(
          supplierReminderMail({
            to: String(c.email),
            name: String(c.full_name).split(" ")[0],
            organization: String(org.name),
            supplier: supplier.name,
            items,
            link: `${base}/`,
            locale,
          }),
        );
        await asSystem(
          (tx) => tx`update public.supplier_contacts set last_reminded_at = now() where id = ${c.id}`,
        );
        sent++;
      } catch (e) {
        console.error("[portal] reminder failed", e instanceof Error ? e.message : String(e));
      }
    }
  }
  return sent;
}
