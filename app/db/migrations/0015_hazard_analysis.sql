-- Hazard analysis of raw materials (step 1 and 2 of NVWA Informatieblad 64): per product group the hazards,
-- their likelihood and severity, and the outcome low/medium/high. Hazards whose outcome must be secured
-- (by default medium and high) are controlled through the supplier; the supplier module asks for evidence.
-- Content from Jan Posthumus' supplier app (risicoregister, lib/risico.ts, server/haccp.ts).
-- 1. Each organisation has its own method (scale, thresholds, which outcomes to secure): hazard_methods.
-- 2. The database sets the outcome from likelihood x severity, and "relevant" from the outcome,
--    so the register always follows the method. A different outcome is set by hand (risk_source manual)
--    with the reason in risk_raw.
-- 3. Nothing is deleted: product groups and hazards are archived. Supplier answers will refer to them.

create table public.hazard_methods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  scale int not null default 3 check (scale between 2 and 10),
  medium_from int not null default 3 check (medium_from >= 1),
  high_from int not null default 6,
  secure_levels text[] not null default array['medium', 'high'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (high_from > medium_from and high_from <= scale * scale),
  check (secure_levels <@ array['low', 'medium', 'high'])
);

create table public.product_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  external_ref text,
  archived_at timestamptz,
  archived_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index product_groups_code on public.product_groups (organization_id, lower(code));

create table public.hazards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_group_id uuid not null references public.product_groups(id) on delete restrict,
  name text not null,
  category text not null default 'chemical' check (category in ('microbiological', 'chemical', 'physical', 'allergen')),
  likelihood int check (likelihood between 1 and 10),
  severity int check (severity between 1 and 10),
  risk_level text check (risk_level in ('low', 'medium', 'high')),
  risk_source text check (risk_source in ('score', 'outcome', 'manual')),
  risk_raw text,
  relevant boolean not null default true,
  control text not null default 'supplier' check (control in ('supplier', 'own_process', 'both')),
  rationale text,
  source text not null default 'manual' check (source in ('manual', 'import')),
  external_ref text,
  archived_at timestamptz,
  archived_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.hazards (organization_id, product_group_id);

create table public.hazard_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  version int not null,
  file_path text references public.files(path),
  file_name text not null,
  summary jsonb not null default '{}',
  imported_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, version)
);

do $$
declare t text;
begin
  foreach t in array array['hazard_methods', 'product_groups', 'hazards', 'hazard_imports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy member_read on public.%I for select using (public.is_member(organization_id))', t);
    execute format('create policy permitted_insert on public.%I for insert with check (public.has_permission(organization_id, %L))', t, 'haccp.manage');
    execute format('create policy permitted_update on public.%I for update using (public.has_permission(organization_id, %L)) with check (public.has_permission(organization_id, %L))', t, 'haccp.manage', 'haccp.manage');
    -- No delete policy: archive instead. System work (import, agent) may.
    execute format('create policy system_all on public.%I using (public.is_system()) with check (public.is_system())', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Uploaded hazard analyses (Excel, PDF, Word) are kept as evidence.
drop policy if exists files_upload on public.files;
create policy files_upload on public.files for insert
  with check (
    public.has_permission(organization_id, 'documents.edit')
    or (split_part(path, '/', 2) in ('maintenance', 'ai-inbox', 'machine-validation')
        and public.has_permission(organization_id, 'records.edit'))
    or (split_part(path, '/', 2) = 'hazard-analysis' and public.has_permission(organization_id, 'haccp.manage'))
  );

-- ---------------------------------------------------------------------------
-- Outcome and relevance
-- ---------------------------------------------------------------------------

create or replace function public.hazard_level(m public.hazard_methods, likelihood int, severity int)
returns text language sql immutable set search_path = public as $$
  select case
    when likelihood is null or severity is null then null
    when likelihood * severity >= coalesce(m.high_from, 6) then 'high'
    when likelihood * severity >= coalesce(m.medium_from, 3) then 'medium'
    else 'low'
  end;
$$;

create or replace function public.hazard_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m public.hazard_methods;
  me public.people := public.current_person();
  secure text[];
begin
  if tg_op = 'UPDATE' and old.product_group_id is distinct from new.product_group_id then
    raise exception 'A hazard stays in its product group; archive it and add it to the other group';
  end if;
  select * into m from public.hazard_methods where organization_id = new.organization_id;
  secure := coalesce(m.secure_levels, array['medium', 'high']);
  if (new.likelihood is not null and new.likelihood > coalesce(m.scale, 3))
     or (new.severity is not null and new.severity > coalesce(m.scale, 3)) then
    raise exception 'Likelihood and severity run from 1 to %', coalesce(m.scale, 3);
  end if;
  if coalesce(new.risk_source, 'score') = 'score' then
    new.risk_level := public.hazard_level(m, new.likelihood, new.severity);
    new.risk_source := case when new.risk_level is null then null else 'score' end;
    new.risk_raw := case when new.risk_level is null then null
      else new.likelihood || ' x ' || new.severity || ' = ' || (new.likelihood * new.severity) end;
  elsif new.risk_level is null then
    raise exception 'A hazard with a set outcome needs low, medium or high';
  elsif new.risk_source = 'manual' and (
      coalesce(trim(new.risk_raw), '') = ''
      or (tg_op = 'UPDATE' and old.risk_source is distinct from 'manual' and new.risk_raw is not distinct from old.risk_raw)
    ) then
    raise exception 'Give the reason for an outcome set by hand';
  end if;
  if new.risk_level is not null then
    new.relevant := new.risk_level = any (secure);
  end if;
  if new.archived_at is not null and (tg_op = 'INSERT' or old.archived_at is null) then
    new.archived_by := coalesce(me.full_name, 'System');
  elsif new.archived_at is null then
    new.archived_by := null;
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.hazards
  for each row execute function public.hazard_guard();
create trigger audit after insert or update or delete on public.hazards
  for each row execute function public.audit_row();

create or replace function public.product_group_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if new.archived_at is not null and (tg_op = 'INSERT' or old.archived_at is null) then
    new.archived_by := coalesce(me.full_name, 'System');
  elsif new.archived_at is null then
    new.archived_by := null;
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.product_groups
  for each row execute function public.product_group_guard();
create trigger audit after insert or update or delete on public.product_groups
  for each row execute function public.audit_row();

-- A changed method re-applies to the register: outcomes from likelihood x severity and relevance.
create or replace function public.hazard_method_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Touching each hazard runs hazard_guard, which applies the new method.
  update public.hazards set updated_at = now() where organization_id = new.organization_id;
  return new;
end $$;

create trigger reapply after insert or update on public.hazard_methods
  for each row execute function public.hazard_method_changed();
create trigger audit after insert or update or delete on public.hazard_methods
  for each row execute function public.audit_row();

create or replace function public.hazard_import_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if tg_op = 'UPDATE' then raise exception 'An import record cannot be changed'; end if;
  select coalesce(max(version), 0) + 1 into new.version from public.hazard_imports where organization_id = new.organization_id;
  new.imported_by := coalesce(me.full_name, new.imported_by, 'System');
  return new;
end $$;

create trigger guard before insert or update on public.hazard_imports
  for each row execute function public.hazard_import_guard();
create trigger audit after insert or update or delete on public.hazard_imports
  for each row execute function public.audit_row();
