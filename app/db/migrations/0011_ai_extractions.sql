-- Reading form input from uploaded documents with AI.
-- 1. Documents uploaded for this go to <org>/ai-inbox/; anyone who may register records may upload there.
-- 2. ai_extractions keeps what was read from which file, by whom, and which record it ended up in.
--    That is the audit evidence: the original file plus what the AI read from it.

drop policy if exists files_upload on public.files;
create policy files_upload on public.files for insert
  with check (
    public.has_permission(organization_id, 'documents.edit')
    or (split_part(path, '/', 2) in ('maintenance', 'ai-inbox')
        and public.has_permission(organization_id, 'records.edit'))
  );

create table public.ai_extractions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  file_path text not null references public.files(path),
  form text not null,
  document_type text,
  matches boolean not null,
  reason text,
  "values" jsonb not null default '{}',
  model text,
  table_name text,
  row_id uuid,
  auto_saved boolean not null default false,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  linked_at timestamptz
);
create index on public.ai_extractions (organization_id, created_at desc);
create index on public.ai_extractions (table_name, row_id);

alter table public.ai_extractions enable row level security;
alter table public.ai_extractions force row level security;
create policy ai_extractions_read on public.ai_extractions for select
  using (public.is_member(organization_id));
create policy ai_extractions_insert on public.ai_extractions for insert
  with check (public.has_permission(organization_id, 'records.edit'));
-- Only linking to the saved record; what was read is never changed.
create policy ai_extractions_link on public.ai_extractions for update
  using (public.has_permission(organization_id, 'records.edit') and row_id is null)
  with check (public.has_permission(organization_id, 'records.edit'));

create or replace function public.guard_ai_extraction()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.file_path is distinct from old.file_path or new."values" is distinct from old."values"
     or new.matches is distinct from old.matches or new.document_type is distinct from old.document_type
     or new.organization_id is distinct from old.organization_id or new.created_by is distinct from old.created_by then
    raise exception 'What the AI read from a document cannot be changed';
  end if;
  return new;
end $$;
create trigger guard before update on public.ai_extractions
  for each row execute function public.guard_ai_extraction();
