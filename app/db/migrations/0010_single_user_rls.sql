-- Row level security with one database user.
-- On Supabase the API roles were subject to RLS and the policy helpers ran as a superuser that was
-- not. Here the app connects as the table owner, so:
--   1. RLS is FORCED on every business table: the policies apply to the owner too.
--   2. The policy helpers read membership from public.memberships, a table without RLS that
--      triggers keep in step with people and roles. Reading people inside a people policy would
--      otherwise recurse.
--   3. Server housekeeping (data import, membership rebuild) sets app.system = on; the quality
--      agent sets the service role claim. Both count as "system" for the helpers; the workflow
--      triggers still stop the agent from deciding (guard_workflow uses is_service()).
-- audit_log is forced too; only the audit trigger writes to it (as system). counters keeps RLS
-- enabled but not forced: only the numbering functions touch it and it holds no business data.

create or replace function public.is_system()
returns boolean language sql stable set search_path = public as $$
  select public.is_service() or coalesce(current_setting('app.system', true), '') = 'on';
$$;

create table public.memberships (
  user_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  person_id uuid not null,
  permissions text[] not null default '{}',
  primary key (user_id, organization_id)
);

create or replace function public.is_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_system()
      or exists (select 1 from public.memberships where user_id = auth.uid() and organization_id = org);
$$;

create or replace function public.has_permission(org uuid, perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_system()
      or exists (select 1 from public.memberships
                 where user_id = auth.uid() and organization_id = org and perm = any (permissions));
$$;

-- Recomputes the memberships of one organisation from people and roles.
create or replace function public.refresh_memberships(org uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.system', 'on', true);
  delete from public.memberships where organization_id = org;
  insert into public.memberships (user_id, organization_id, person_id, permissions)
  select p.user_id, p.organization_id, p.id, coalesce(r.permissions, '{}')
  from public.people p
  left join public.roles r on r.organization_id = p.organization_id and r.key = p.role_key
  where p.organization_id = org and p.active and p.user_id is not null
  on conflict (user_id, organization_id) do nothing;
  perform set_config('app.system', '', true);
end $$;

create or replace function public.memberships_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.refresh_memberships(old.organization_id); end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.organization_id is distinct from old.organization_id) then
    perform public.refresh_memberships(new.organization_id);
  end if;
  perform set_config('app.system', was_system, true);
  return null;
end $$;

create trigger memberships after insert or update or delete on public.people
  for each row execute function public.memberships_changed();
create trigger memberships after insert or update or delete on public.roles
  for each row execute function public.memberships_changed();

-- Existing data.
do $$
declare o uuid;
begin
  for o in select id from public.organizations loop
    perform public.refresh_memberships(o);
  end loop;
end $$;

-- Force RLS on the business tables, files and organisations.
do $$
declare t text;
begin
  foreach t in array array[
    'organizations','roles','people','list_items','control_points','measurements','limit_sets','suppliers',
    'lab_results','actions','complaints','holds','deliveries','equipment','tasks','documents','document_versions',
    'agent_rules','findings','agent_runs','document_categories','system_maintenance','qa_meetings','files',
    'audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    -- System work (data import, the agent) reaches every row, as the service role did on Supabase.
    execute format('create policy system_all on public.%I using (public.is_system()) with check (public.is_system())', t);
  end loop;
end $$;

-- Anyone signed in may change their own language: this ran past RLS as definer on Supabase.
create or replace function public.set_my_locale(new_locale text)
returns void language plpgsql security definer set search_path = public as $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  if new_locale not in ('en', 'nl') then raise exception 'Unsupported language'; end if;
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform set_config('app.system', 'on', true);
  update public.people set locale = new_locale, updated_at = now() where user_id = auth.uid();
  perform set_config('app.system', was_system, true);
end $$;

-- The audit trigger writes history as system (policy system_all above); users only read it.

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people;
  changes jsonb := null;
  k text;
  actor text;
  kind text;
  rec jsonb;
  was_system text := coalesce(current_setting('app.system', true), '');
begin
  me := public.current_person();
  if me.id is not null then
    actor := me.full_name; kind := 'user';
  elsif public.is_service() then
    actor := coalesce(nullif(current_setting('app.actor', true), ''), 'Quality agent'); kind := 'agent';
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
