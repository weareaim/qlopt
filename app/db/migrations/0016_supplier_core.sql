-- Supplier management, core (phase 3 of the plan in docs/plan): supplier types, the documents asked of
-- each type, documents with versions, articles, and the product groups a supplier delivers.
-- From Jan Posthumus' supplier app (schema.ts, documents.ts). The standard set of types and document
-- types lives in src/domain/templates/suppliers.ts; the server copies it to an organisation that has none.
-- 1. Every upload is a new version (numbered here). A reviewed version cannot be changed.
-- 2. Approving or rejecting needs suppliers.approve; rejecting needs a reason; an approved certificate
--    needs its expiry date. Without a date, an approval is valid for the type's validity in months.
-- 3. suppliers.certificates and suppliers.specification_valid_until now follow from the approved
--    documents (kept for goods in, reports and the agent). Nothing is deleted.

create table public.supplier_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  name text not null,
  kind text not null default 'goods' check (kind in ('goods', 'service')),
  description text,
  uses_product_groups boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key)
);

create table public.supplier_document_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  name text not null,
  scope text not null check (scope in ('supplier', 'article')),
  supplier_types text[] not null default '{}',
  validity_months int check (validity_months between 1 and 120),
  required boolean not null default true,
  alt_group text,
  required_when text,
  section text,
  is_certificate boolean not null default false,
  active boolean not null default true,
  description text,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key)
);

alter table public.suppliers
  add column supplier_type text,
  add column external_ref text,
  add column exception_reason text check (exception_reason in ('customer', 'agent', 'scarcity')),
  add column exception_note text,
  add column exception_by text,
  add column exception_at timestamptz,
  add column inactive boolean not null default false,
  add column profile jsonb not null default '{}';

create table public.supplier_articles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  article_number text not null,
  name text not null,
  product_group_id uuid references public.product_groups(id) on delete restrict,
  product_type text check (product_type in ('trade', 'private_label', 'processing')),
  category text check (category in ('chilled', 'ambient', 'packaging', 'cleaning')),
  discontinued boolean not null default false,
  ean text,
  packaging_level text check (packaging_level in ('primary', 'secondary', 'tertiary')),
  shelf_life_days int check (shelf_life_days >= 0),
  ph numeric check (ph between 0 and 14),
  aw numeric check (aw between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index supplier_articles_number on public.supplier_articles (organization_id, lower(article_number));
create index on public.supplier_articles (supplier_id);

create table public.supplier_product_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_group_id uuid not null references public.product_groups(id) on delete restrict,
  analysis_frequency text check (analysis_frequency in ('monthly', 'bimonthly', 'quarterly', 'half_yearly', 'yearly')),
  frequency_rationale text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, product_group_id)
);

create table public.supplier_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  article_id uuid references public.supplier_articles(id) on delete restrict,
  type_key text not null,
  version int not null default 0,
  file_path text references public.files(path),
  file_name text,
  mime_type text,
  size bigint,
  scheme text,
  issuer text,
  valid_until date,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  note text,
  review_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  uploaded_by text,
  uploaded_via text not null default 'qa' check (uploaded_via in ('qa', 'supplier', 'import', 'conversion')),
  form_data jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.supplier_documents (organization_id, supplier_id);
create index on public.supplier_documents (supplier_id, type_key, article_id, version desc);

do $$
declare
  t text;
  perm text;
begin
  foreach t in array array['supplier_types', 'supplier_document_types', 'supplier_articles', 'supplier_product_groups', 'supplier_documents'] loop
    perm := case when t in ('supplier_types', 'supplier_document_types', 'supplier_product_groups') then 'suppliers.approve' else 'records.edit' end;
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy member_read on public.%I for select using (public.is_member(organization_id))', t);
    execute format('create policy permitted_insert on public.%I for insert with check (public.has_permission(organization_id, %L))', t, perm);
    execute format('create policy permitted_update on public.%I for update using (public.has_permission(organization_id, %L)) with check (public.has_permission(organization_id, %L))', t, perm, perm);
    execute format('create policy system_all on public.%I using (public.is_system()) with check (public.is_system())', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;
-- Unlinking a product group from a supplier is allowed; types, articles and documents are deactivated, not deleted.
create policy permitted_delete on public.supplier_product_groups for delete
  using (public.has_permission(organization_id, 'suppliers.approve'));

-- Supplier documents are uploaded by anyone who may register records.
drop policy if exists files_upload on public.files;
create policy files_upload on public.files for insert
  with check (
    public.has_permission(organization_id, 'documents.edit')
    or (split_part(path, '/', 2) in ('maintenance', 'ai-inbox', 'machine-validation', 'supplier-documents')
        and public.has_permission(organization_id, 'records.edit'))
    or (split_part(path, '/', 2) = 'hazard-analysis' and public.has_permission(organization_id, 'haccp.manage'))
  );

-- ---------------------------------------------------------------------------
-- Documents: versions and review
-- ---------------------------------------------------------------------------

create or replace function public.supplier_document_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people := public.current_person();
  dt public.supplier_document_types;
  sys boolean := public.is_system();
begin
  select * into dt from public.supplier_document_types where organization_id = new.organization_id and key = new.type_key;
  if dt.id is null then raise exception 'Unknown document type'; end if;
  if (dt.scope = 'article') <> (new.article_id is not null) then
    raise exception 'This document type belongs to %', case when dt.scope = 'article' then 'an article' else 'the supplier' end;
  end if;
  if new.article_id is not null and not exists (
    select 1 from public.supplier_articles a where a.id = new.article_id and a.supplier_id = new.supplier_id
  ) then
    raise exception 'The article belongs to another supplier';
  end if;

  if tg_op = 'INSERT' then
    select coalesce(max(version), 0) + 1 into new.version from public.supplier_documents
    where supplier_id = new.supplier_id and type_key = new.type_key and article_id is not distinct from new.article_id;
    new.uploaded_by := coalesce(me.full_name, new.uploaded_by, 'System');
    if not sys then
      new.status := 'submitted';
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.uploaded_via := case when new.uploaded_via = 'supplier' then 'supplier' else 'qa' end;
    end if;
    if new.file_path is null and new.form_data is null and not sys then
      raise exception 'Upload a file or fill in the form';
    end if;
    return new;
  end if;

  -- UPDATE: what was uploaded stays as it was.
  new.supplier_id := old.supplier_id;
  new.article_id := old.article_id;
  new.type_key := old.type_key;
  new.version := old.version;
  new.file_path := old.file_path;
  new.file_name := old.file_name;
  new.mime_type := old.mime_type;
  new.size := old.size;
  new.form_data := old.form_data;
  new.uploaded_by := old.uploaded_by;
  new.uploaded_via := old.uploaded_via;
  if old.status <> 'submitted' and not sys then
    raise exception 'A reviewed version cannot be changed; upload a new version';
  end if;
  if new.status is distinct from old.status then
    if public.is_service() then raise exception 'The quality agent cannot review supplier documents'; end if;
    if not sys and not public.has_permission(new.organization_id, 'suppliers.approve') then
      raise exception 'Only people allowed to approve suppliers can review documents';
    end if;
    if new.status = 'rejected' and coalesce(trim(new.review_note), '') = '' then
      raise exception 'A rejection needs a reason';
    end if;
    if new.status = 'approved' then
      if new.valid_until is null and dt.validity_months is not null then
        new.valid_until := (current_date + make_interval(months => dt.validity_months))::date;
      end if;
      if new.valid_until is null and dt.is_certificate then
        raise exception 'Fill in the expiry date of the certificate';
      end if;
    end if;
    new.reviewed_by := coalesce(me.full_name, 'System');
    new.reviewed_at := now();
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.supplier_documents
  for each row execute function public.supplier_document_guard();

-- Certificates and the specification date of the supplier follow from the latest approved versions.
create or replace function public.supplier_document_summary()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  was_system text := coalesce(current_setting('app.system', true), '');
  certs jsonb;
  spec date;
begin
  with latest as (
    select distinct on (d.type_key, d.article_id) d.*, t.is_certificate, t.name as type_name
    from public.supplier_documents d
    join public.supplier_document_types t on t.organization_id = d.organization_id and t.key = d.type_key
    where d.supplier_id = new.supplier_id and d.status = 'approved'
    order by d.type_key, d.article_id, d.version desc
  )
  select
    coalesce(jsonb_agg(jsonb_build_object('scheme', coalesce(nullif(trim(scheme), ''), type_name), 'valid_until', valid_until)
      order by valid_until) filter (where is_certificate and valid_until is not null), '[]'),
    max(valid_until) filter (where type_key = 'supplier_specification')
  into certs, spec
  from latest;
  perform set_config('app.system', 'on', true);
  update public.suppliers set certificates = certs, specification_valid_until = spec
  where id = new.supplier_id and (certificates is distinct from certs or specification_valid_until is distinct from spec);
  perform set_config('app.system', was_system, true);
  return null;
end $$;

create trigger summary after insert or update on public.supplier_documents
  for each row execute function public.supplier_document_summary();

-- Who allowed a supplier provisionally, and when.
create or replace function public.supplier_exception_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if new.exception_reason is distinct from old.exception_reason then
    if not public.is_system() and not public.has_permission(new.organization_id, 'suppliers.approve') then
      raise exception 'Only people allowed to approve suppliers can allow one provisionally';
    end if;
    if new.exception_reason is not null and coalesce(trim(new.exception_note), '') = '' then
      raise exception 'Explain why the supplier is allowed provisionally';
    end if;
    new.exception_by := case when new.exception_reason is null then null else coalesce(me.full_name, 'System') end;
    new.exception_at := case when new.exception_reason is null then null else now() end;
  end if;
  return new;
end $$;

create trigger exception_guard before update on public.suppliers
  for each row execute function public.supplier_exception_guard();
