-- Document categories (the chapters of the quality manual) and uploaded files per version.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table public.document_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number int not null,
  prefix text not null check (prefix ~ '^[A-Z0-9&]{1,8}$'),
  name text not null,
  description text,
  icon text not null default 'folder',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number),
  unique (organization_id, prefix)
);
create index on public.document_categories (organization_id);

alter table public.document_categories enable row level security;
create policy member_read on public.document_categories for select to authenticated
  using (public.is_member(organization_id));
create policy permitted_insert on public.document_categories for insert to authenticated
  with check (public.has_permission(organization_id, 'settings.manage'));
create policy permitted_update on public.document_categories for update to authenticated
  using (public.has_permission(organization_id, 'settings.manage'))
  with check (public.has_permission(organization_id, 'settings.manage'));
create policy permitted_delete on public.document_categories for delete to authenticated
  using (public.has_permission(organization_id, 'settings.manage'));

create trigger touch before update on public.document_categories
  for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.document_categories
  for each row execute function public.audit_row();

grant select, insert, update, delete on public.document_categories to authenticated;
grant all on public.document_categories to service_role;

-- The default chapters of an IFS / BRCGS quality manual. Names are English and shown translated.
create or replace function public.seed_document_categories(org uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.document_categories (organization_id, number, prefix, name, description, icon)
  select org, c.number, c.prefix, c.name, c.description, c.icon
  from (values
    (1, 'GEN', 'General', 'Contents, changes, definitions and standard reference', 'book-open'),
    (2, 'ORG', 'Organisation', 'Organisation, tasks and responsibilities', 'building'),
    (3, 'PRD', 'Products and services', 'Products and services', 'package'),
    (4, 'PRC', 'Process flows and descriptions', 'Site plan and process flow diagrams', 'workflow'),
    (5, 'PRP', 'Prerequisite programmes', 'Basic conditions for hygienic production', 'shield-check'),
    (6, 'HRA', 'Hazard and risk analysis', 'Hazard and risk analyses', 'triangle-alert'),
    (7, 'CCP', 'Specific control measures', 'Critical control points and their monitoring', 'target'),
    (8, 'OPS', 'Realisation processes', 'Purchasing, production, storage and delivery', 'factory'),
    (9, 'SUP', 'Supporting processes', 'Hygiene, cleaning, maintenance and training', 'wrench'),
    (10, 'MSR', 'Measures', 'Nonconformities, complaints, actions and traceability', 'clipboard-check'),
    (11, 'VAL', 'Validation', 'Validation of processes and shelf life', 'badge-check'),
    (12, 'VER', 'Verification', 'Audits, analyses and verification', 'search-check'),
    (13, 'APP', 'Appendices', 'Other appendices', 'paperclip')
  ) as c(number, prefix, name, description, icon)
  where not exists (select 1 from public.document_categories d where d.organization_id = org);
$$;
revoke execute on function public.seed_document_categories(uuid) from public, anon, authenticated;

select public.seed_document_categories(id) from public.organizations;

-- New organisations get the default chapters too.
create or replace function public.seed_categories_for_new_org()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_document_categories(new.id);
  return new;
end $$;
revoke execute on function public.seed_categories_for_new_org() from public, anon, authenticated;
create trigger seed_document_categories after insert on public.organizations
  for each row execute function public.seed_categories_for_new_org();

-- ---------------------------------------------------------------------------
-- Documents belong to a category; the free-text section is kept for older rows only.
-- ---------------------------------------------------------------------------
alter table public.documents
  add column category_id uuid references public.document_categories(id) on delete restrict,
  alter column section drop not null;
create index on public.documents (category_id);

-- Existing documents go to the first chapter; they can be moved in the app.
update public.documents d
set category_id = (
  select c.id from public.document_categories c
  where c.organization_id = d.organization_id order by c.number limit 1
)
where d.category_id is null;

-- ---------------------------------------------------------------------------
-- Files per version
-- ---------------------------------------------------------------------------
alter table public.document_versions
  add column storage_path text,
  add column mime_type text,
  add column file_size bigint;

-- An approved file is as fixed as approved text.
create or replace function public.protect_document_versions()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and old.status in ('approved', 'superseded') then
    raise exception 'Approved versions are kept for the record and cannot be deleted';
  end if;
  if tg_op = 'UPDATE' and old.status in ('approved', 'superseded') then
    if new.body is distinct from old.body or new.change_reason is distinct from old.change_reason
       or new.version is distinct from old.version or new.storage_path is distinct from old.storage_path then
      raise exception 'Approved versions cannot be changed; create a new version instead';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Replacing the file of a draft also makes you an author.
create or replace function public.track_authors()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if me.id is not null and new.status in ('draft', 'in_review') and (
       tg_op = 'INSERT' or new.body is distinct from old.body or new.change_reason is distinct from old.change_reason
       or new.storage_path is distinct from old.storage_path
     ) and not (me.full_name = any (new.authors)) then
    new.authors := array_append(new.authors, me.full_name);
  end if;
  return new;
end $$;
revoke execute on function public.track_authors(), public.protect_document_versions() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: one private bucket, a folder per organisation (<organisation id>/<document id>/...)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 26214400)
on conflict (id) do nothing;

-- The organisation a storage path belongs to (its first folder), or null when it is not an id.
create or replace function public.storage_org(path text)
returns uuid language sql immutable set search_path = public as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-fA-F-]{36}$' then split_part(path, '/', 1)::uuid end;
$$;
grant execute on function public.storage_org(text) to authenticated;

create policy documents_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.is_member(public.storage_org(name)));
create policy documents_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.has_permission(public.storage_org(name), 'documents.edit'));
-- Files are never overwritten or removed from the app: a new version gets a new file.
