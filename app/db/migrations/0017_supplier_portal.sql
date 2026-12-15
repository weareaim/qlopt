-- Supplier portal: contact people of a supplier sign in and upload their own documents.
-- A contact is never a member of the organisation: it has no row in people or memberships, so every
-- existing policy (is_member, has_permission) refuses it. The policies below add exactly what the
-- portal needs, limited to the contact's own supplier:
--   read  the organisation's name, supplier types and document types, its own supplier, articles,
--         documents and files under <org>/supplier-documents/<supplier>/
--   add   a new document version (always "submitted", uploaded via the supplier) and its file.
-- Reviewing, changing or removing stays with the organisation.
-- portal_access mirrors the active, linked contacts in a table without RLS (as memberships does for
-- people), so the policy helpers can read it without recursion.

create table public.supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  locale text not null default 'nl' check (locale in ('nl', 'en')),
  active boolean not null default true,
  user_id uuid unique references auth.users(id) on delete set null,
  invited_at timestamptz,
  invited_by text,
  accepted_at timestamptz,
  last_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, email)
);
create index on public.supplier_contacts (organization_id, supplier_id);

create table public.portal_access (
  user_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  contact_id uuid not null references public.supplier_contacts(id) on delete cascade,
  full_name text not null
);

create or replace function public.portal_supplier()
returns uuid language sql stable security definer set search_path = public as $$
  select supplier_id from public.portal_access where user_id = auth.uid();
$$;

create or replace function public.portal_org()
returns uuid language sql stable security definer set search_path = public as $$
  select organization_id from public.portal_access where user_id = auth.uid();
$$;

create or replace function public.portal_contact_name()
returns text language sql stable security definer set search_path = public as $$
  select full_name from public.portal_access where user_id = auth.uid();
$$;

create or replace function public.portal_access_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    delete from public.portal_access where contact_id = old.id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.active and new.user_id is not null then
    insert into public.portal_access (user_id, organization_id, supplier_id, contact_id, full_name)
    values (new.user_id, new.organization_id, new.supplier_id, new.id, new.full_name)
    on conflict (user_id) do update set organization_id = excluded.organization_id,
      supplier_id = excluded.supplier_id, contact_id = excluded.contact_id, full_name = excluded.full_name;
  end if;
  return null;
end $$;

create trigger portal_access after insert or update or delete on public.supplier_contacts
  for each row execute function public.portal_access_sync();

-- What only the server sets: the login, invitations, reminders. A contact keeps its supplier.
create or replace function public.supplier_contact_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_system() then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := null; new.invited_at := null; new.invited_by := null;
    new.accepted_at := null; new.last_reminded_at := null;
    return new;
  end if;
  new.organization_id := old.organization_id;
  new.supplier_id := old.supplier_id;
  new.user_id := old.user_id;
  new.invited_at := old.invited_at;
  new.invited_by := old.invited_by;
  new.accepted_at := old.accepted_at;
  new.last_reminded_at := old.last_reminded_at;
  -- With a login the address is the login's: change it by adding a new contact.
  if old.user_id is not null and new.email <> old.email then
    raise exception 'The email address of a contact with a login cannot change; add a new contact';
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.supplier_contacts
  for each row execute function public.supplier_contact_guard();

alter table public.supplier_contacts enable row level security;
alter table public.supplier_contacts force row level security;
create policy member_read on public.supplier_contacts for select using (public.is_member(organization_id));
create policy permitted_insert on public.supplier_contacts for insert
  with check (public.has_permission(organization_id, 'suppliers.approve')
    and exists (select 1 from public.suppliers s where s.id = supplier_id and s.organization_id = supplier_contacts.organization_id));
create policy permitted_update on public.supplier_contacts for update
  using (public.has_permission(organization_id, 'suppliers.approve'))
  with check (public.has_permission(organization_id, 'suppliers.approve'));
create policy own_read on public.supplier_contacts for select using (user_id = auth.uid() and active);
create policy system_all on public.supplier_contacts using (public.is_system()) with check (public.is_system());
create trigger touch before update on public.supplier_contacts for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.supplier_contacts for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- What a contact may read and add
-- ---------------------------------------------------------------------------
create policy portal_read on public.organizations for select using (id = public.portal_org());
create policy portal_read on public.suppliers for select using (id = public.portal_supplier());
create policy portal_read on public.supplier_types for select using (organization_id = public.portal_org());
create policy portal_read on public.supplier_document_types for select using (organization_id = public.portal_org());
create policy portal_read on public.supplier_articles for select using (supplier_id = public.portal_supplier());
create policy portal_read on public.supplier_documents for select using (supplier_id = public.portal_supplier());
create policy portal_insert on public.supplier_documents for insert
  with check (supplier_id = public.portal_supplier() and organization_id = public.portal_org() and uploaded_via = 'supplier');

create policy portal_read on public.files for select
  using (split_part(path, '/', 1) = public.portal_org()::text
     and split_part(path, '/', 2) = 'supplier-documents'
     and split_part(path, '/', 3) = public.portal_supplier()::text);
create policy portal_upload on public.files for insert
  with check (organization_id = public.portal_org()
     and split_part(path, '/', 1) = public.portal_org()::text
     and split_part(path, '/', 2) = 'supplier-documents'
     and split_part(path, '/', 3) = public.portal_supplier()::text);

-- A version from the portal carries the contact's name and waits for review (after the guard).
create or replace function public.supplier_document_portal()
returns trigger language plpgsql security definer set search_path = public as $$
declare contact text := public.portal_contact_name();
begin
  if public.is_system() or contact is null or public.current_person() is not null then return new; end if;
  -- Only a file from the contact's own folder (a foreign key alone would accept any path).
  if new.file_path is not null and new.file_path not like
     (public.portal_org()::text || '/supplier-documents/' || public.portal_supplier()::text || '/%') then
    raise exception 'This file belongs to another folder';
  end if;
  new.uploaded_via := 'supplier';
  new.uploaded_by := contact;
  new.status := 'submitted';
  new.review_note := null;
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end $$;

create trigger portal_guard before insert on public.supplier_documents
  for each row execute function public.supplier_document_portal();

-- History names the contact instead of "System".
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people;
  changes jsonb := null;
  k text;
  actor text;
  kind text;
  rec jsonb;
  contact text;
  was_system text := coalesce(current_setting('app.system', true), '');
begin
  me := public.current_person();
  contact := public.portal_contact_name();
  if me.id is not null then
    actor := me.full_name; kind := 'user';
  elsif public.is_service() then
    actor := coalesce(nullif(current_setting('app.actor', true), ''), 'Quality agent'); kind := 'agent';
  elsif contact is not null and not public.is_system() then
    actor := contact || ' (supplier)'; kind := 'user';
  else
    actor := 'System'; kind := 'system';
  end if;

  if tg_op = 'UPDATE' then
    changes := '{}'::jsonb;
    for k in select jsonb_object_keys(to_jsonb(new)) loop
      if k <> 'updated_at' and (to_jsonb(new) -> k) is distinct from (to_jsonb(old) -> k) then
        changes := changes || jsonb_build_object(k, jsonb_build_object('from', to_jsonb(old) -> k, 'to', to_jsonb(new) -> k));
      end if;
    end loop;
    if changes = '{}'::jsonb then return new; end if;
  end if;

  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  perform set_config('app.system', 'on', true);
  insert into public.audit_log (organization_id, table_name, row_id, action, changes, actor_id, actor_name, actor_kind)
  values ((rec ->> 'organization_id')::uuid, tg_table_name, (rec ->> 'id')::uuid, lower(tg_op), changes, me.id, actor, kind);
  perform set_config('app.system', was_system, true);
  return case when tg_op = 'DELETE' then old else new end;
end $$;
