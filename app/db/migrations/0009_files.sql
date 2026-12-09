-- Uploaded files (document versions, maintenance attachments), stored in the database:
-- backed up with the data, and the software stays one database plus one server.
-- path = <organisation id>/<folder>/<random id>/<file name>; the first folder decides access.
create or replace function public.storage_org(path text)
returns uuid language sql immutable set search_path = public as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-fA-F-]{36}$' then split_part(path, '/', 1)::uuid end;
$$;
grant execute on function public.storage_org(text) to authenticated;

create table public.files (
  path text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  mime_type text,
  size bigint not null,
  data bytea not null,
  created_at timestamptz not null default now(),
  check (public.storage_org(path) = organization_id),
  check (size <= 26214400)
);
create index on public.files (organization_id);

alter table public.files enable row level security;
create policy files_read on public.files for select to authenticated
  using (public.is_member(organization_id));
create policy files_upload on public.files for insert to authenticated
  with check (
    public.has_permission(organization_id, 'documents.edit')
    or (split_part(path, '/', 2) = 'maintenance' and public.has_permission(organization_id, 'records.edit'))
  );
-- Files are never overwritten or removed from the app: a new version gets a new file.
grant select, insert on public.files to authenticated;
