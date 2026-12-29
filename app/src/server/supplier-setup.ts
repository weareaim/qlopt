// Gives every organisation the standard set for supplier management when it has none yet, and converts
// the earlier certificate list of each supplier into approved documents. Runs as system, at server start
// and when someone opens supplier management. Safe to run more than once.
import { DOCUMENT_TYPES, SUPPLIER_TYPES, typeForKind } from "@/domain/templates/suppliers";
import { STANDARD_POSITIONS } from "@/domain/templates/positions";
import { asSystem } from "./db";

export async function installSupplierStandard(organizationId?: string): Promise<void> {
  await asSystem(async (tx) => {
    const orgs = organizationId ? [{ id: organizationId }] : await tx`select id from public.organizations`;
    for (const { id: org } of orgs) {
      const [{ n }] =
        await tx`select count(*)::int as n from public.supplier_types where organization_id = ${org}`;
      if (n === 0) {
        for (const t of SUPPLIER_TYPES)
          await tx`insert into public.supplier_types (organization_id, key, name, kind, description, uses_product_groups, sort)
            values (${org}, ${t.key}, ${t.name}, ${t.kind}, ${t.description ?? null}, ${t.uses_product_groups ?? false}, ${t.sort})
            on conflict (organization_id, key) do nothing`;
        for (const d of DOCUMENT_TYPES)
          await tx`insert into public.supplier_document_types
              (organization_id, key, name, scope, supplier_types, validity_months, required, alt_group, required_when, section, is_certificate, description, sort, form)
            values (${org}, ${d.key}, ${d.name}, ${d.scope}, ${d.supplier_types}, ${d.validity_months}, ${d.required ?? true},
              ${d.alt_group ?? null}, ${d.required_when ?? null}, ${d.section ?? null}, ${d.is_certificate ?? false}, ${d.description ?? null}, ${d.sort}, ${d.form ?? null})
            on conflict (organization_id, key) do nothing`;
      }
      // The standard positions, once: all open, QA decides them.
      const [{ p }] =
        await tx`select count(*)::int as p from public.positions where organization_id = ${org}`;
      if (p === 0)
        for (const x of STANDARD_POSITIONS)
          await tx`insert into public.positions (organization_id, key, title, question, sort)
            values (${org}, ${x.key}, ${x.title}, ${x.question}, ${x.sort}) on conflict (organization_id, key) do nothing`;
      // Suppliers from before supplier types get one from their kind.
      const untyped =
        await tx`select id, kind from public.suppliers where organization_id = ${org} and supplier_types = '{}'`;
      for (const s of untyped)
        await tx`update public.suppliers set supplier_types = ${[typeForKind(String(s.kind ?? ""))]} where id = ${s.id}`;
      // The earlier certificate list becomes approved certificate documents (once per supplier).
      const listed = await tx`
        select s.id, s.certificates from public.suppliers s
        where s.organization_id = ${org} and jsonb_array_length(coalesce(s.certificates, '[]')) > 0
          and not exists (select 1 from public.supplier_documents d where d.supplier_id = s.id and d.uploaded_via = 'conversion')`;
      for (const s of listed)
        for (const c of s.certificates as { scheme: string; valid_until: string }[])
          await tx`insert into public.supplier_documents
              (organization_id, supplier_id, type_key, scheme, valid_until, status, note, reviewed_by, reviewed_at, uploaded_by, uploaded_via)
            values (${org}, ${s.id}, 'gfsi_certificate', ${c.scheme}, ${c.valid_until}, 'approved',
              'Converted from the earlier certificate list', 'System', now(), 'System', 'conversion')`;
    }
  });
}
