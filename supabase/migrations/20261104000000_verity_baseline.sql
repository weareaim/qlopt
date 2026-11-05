-- Verity baseline schema.
-- Principles:
--   * Every business row belongs to an organisation; RLS limits access to members of that organisation.
--   * Permissions come from roles (data), never from names or e-mail addresses in code.
--   * Workflow decisions (release, approval, verification) are enforced in the database, with four eyes.
--   * Every change is written to audit_log, including what the quality agent did.

-- ---------------------------------------------------------------------------
-- Organisations, roles, people
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid generated always as (id) stored,
  name text not null,
  legal_name text,
  sites jsonb not null default '[]',
  standards jsonb not null default '[]',
  language text not null default 'en' check (language in ('en', 'nl')),
  timezone text not null default 'Europe/Amsterdam',
  modules jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  name text not null,
  permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key)
);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  role_key text not null,
  department text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.people (organization_id);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  list_key text not null,
  value text not null,
  label text not null,
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.list_items (organization_id, list_key);

-- ---------------------------------------------------------------------------
-- Access helpers (security definer, so policies can read membership without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.current_person()
returns public.people
language sql stable security definer set search_path = public as $$
  select * from public.people where user_id = auth.uid() and active limit 1;
$$;

create or replace function public.is_member(org uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.people where user_id = auth.uid() and active and organization_id = org);
$$;

create or replace function public.has_permission(org uuid, perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.people p
    join public.roles r on r.organization_id = p.organization_id and r.key = p.role_key
    where p.user_id = auth.uid() and p.active and p.organization_id = org and perm = any (r.permissions)
  );
$$;

-- The quality agent runs server-side with the service role; it may act, but only within its rules.
create or replace function public.is_service()
returns boolean
language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'service_role';
$$;

-- ---------------------------------------------------------------------------
-- HACCP, lab, records
-- ---------------------------------------------------------------------------
create table public.control_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  type text not null check (type in ('CCP', 'OPRP', 'PRP')),
  process_step text not null default '',
  hazard text not null default '',
  limit_min numeric,
  limit_max numeric,
  unit text,
  monitoring text not null default '',
  frequency_per_day int,
  corrective_action text not null default '',
  responsible_role text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  control_point_id uuid not null references public.control_points(id) on delete cascade,
  batch text not null,
  product text,
  value numeric,
  passed boolean,
  measured_at timestamptz not null default now(),
  measured_by text not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.measurements (organization_id, control_point_id, measured_at desc);

create table public.limit_sets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  sample_type text not null,
  parameters jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  kind text not null,
  materials jsonb not null default '[]',
  country text,
  status text not null default 'conditional' check (status in ('approved', 'conditional', 'blocked')),
  risk text not null default 'medium' check (risk in ('low', 'medium', 'high')),
  certificates jsonb not null default '[]',
  specification_valid_until date,
  last_assessed_on date,
  next_review_on date,
  score int check (score between 0 and 40),
  contact_email text,
  status_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lab_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  sample_type text not null,
  product text not null,
  batch text,
  supplier_id uuid references public.suppliers(id) on delete set null,
  sampled_on date not null,
  received_on date,
  laboratory text,
  limit_set_id uuid references public.limit_sets(id) on delete set null,
  results jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'within_spec', 'out_of_spec')),
  evaluated_by text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);

create table public.actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  title text not null,
  description text,
  source_type text,
  source_id uuid,
  source_label text,
  owner_id uuid references public.people(id) on delete set null,
  due_date date,
  food_safety boolean not null default false,
  root_cause text,
  action_taken text,
  preventive_action text,
  status text not null default 'open' check (status in ('draft', 'open', 'in_review', 'closed')),
  verified_by text,
  submitted_by text,
  closed_at timestamptz,
  created_by_agent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
create index on public.actions (organization_id, status);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  received_on date not null default current_date,
  kind text not null check (kind in ('customer', 'supplier', 'internal', 'consumer')),
  category text not null,
  product text not null,
  batch text,
  party text,
  description text not null,
  food_safety boolean not null default false,
  handler_id uuid references public.people(id) on delete set null,
  root_cause text,
  action_taken text,
  submitted_by text,
  status text not null default 'new' check (status in ('new', 'investigating', 'in_review', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);

create table public.holds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  item text not null,
  item_kind text not null default 'finished' check (item_kind in ('finished', 'raw_material', 'packaging', 'other')),
  batch text not null,
  quantity numeric,
  unit text,
  location text,
  reason text not null,
  source_type text,
  source_id uuid,
  source_label text,
  status text not null default 'on_hold' check (status in ('on_hold', 'under_review', 'released', 'rejected', 'destroyed')),
  decision_note text,
  decided_by text,
  decided_at timestamptz,
  created_by_agent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  received_on date not null default current_date,
  supplier_id uuid not null references public.suppliers(id),
  material text not null,
  batch text not null,
  quantity numeric,
  unit text,
  temperature numeric,
  certificate_received boolean not null default false,
  status text not null default 'accepted' check (status in ('accepted', 'on_hold', 'rejected')),
  received_by text,
  status_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  kind text not null,
  location text,
  tolerance text,
  interval_months int not null default 12,
  last_calibrated_on date,
  next_due_on date,
  active boolean not null default true,
  last_calibration_passed boolean,
  last_certificate_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  kind text not null,
  due_date date not null,
  assignee_id uuid references public.people(id) on delete set null,
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  completed_at timestamptz,
  note text,
  recurrence text check (recurrence in ('weekly', 'monthly', 'quarterly', 'yearly')),
  created_by_agent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  title text not null,
  section text not null,
  owner_id uuid references public.people(id) on delete set null,
  review_due_on date,
  current_version text,
  read_and_understood boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code)
);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  version text not null,
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'superseded')),
  change_reason text not null,
  body text,
  file_name text,
  submitted_by text,
  submitted_at timestamptz,
  approved_by text,
  approved_at timestamptz,
  authors text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, version)
);

-- ---------------------------------------------------------------------------
-- Quality agent
-- ---------------------------------------------------------------------------
create table public.agent_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rule_key text not null,
  enabled boolean not null default true,
  autonomy text not null default 'signal' check (autonomy in ('signal', 'prepare', 'act')),
  params jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, rule_key)
);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rule_key text not null,
  fingerprint text not null,
  severity text not null check (severity in ('info', 'warning', 'critical')),
  title text not null,
  detail text not null,
  source_type text not null,
  source_id uuid,
  source_label text not null,
  evidence jsonb not null default '[]',
  autonomy text not null check (autonomy in ('signal', 'prepare', 'act')),
  proposal jsonb,
  outcome text,
  status text not null default 'open' check (status in ('open', 'accepted', 'resolved', 'dismissed')),
  handled_by text,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, fingerprint)
);
create index on public.findings (organization_id, status);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  checked int not null default 0,
  new_findings int not null default 0,
  actions_taken int not null default 0,
  trigger text not null check (trigger in ('schedule', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Audit trail, timestamps, numbering
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  table_name text not null,
  row_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  changes jsonb,
  actor_id uuid,
  actor_name text not null,
  actor_kind text not null check (actor_kind in ('user', 'agent', 'system')),
  at timestamptz not null default now()
);
create index on public.audit_log (table_name, row_id, at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people;
  changes jsonb := null;
  k text;
  actor text;
  kind text;
  rec jsonb;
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
  insert into public.audit_log (organization_id, table_name, row_id, action, changes, actor_id, actor_name, actor_kind)
  values ((rec ->> 'organization_id')::uuid, tg_table_name, (rec ->> 'id')::uuid, lower(tg_op), changes, me.id, actor, kind);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create table public.counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  value int not null default 0,
  primary key (organization_id, key)
);

-- Concurrency-safe numbering: one row per prefix and year, incremented under a row lock.
create or replace function public.next_number(org uuid, prefix text)
returns text language plpgsql security definer set search_path = public as $$
declare
  k text := prefix || '-' || extract(year from now())::int;
  n int;
begin
  insert into public.counters (organization_id, key, value) values (org, k, 1)
  on conflict (organization_id, key) do update set value = public.counters.value + 1
  returning value into n;
  return k || '-' || lpad(n::text, 3, '0');
end $$;

create or replace function public.set_number()
returns trigger language plpgsql as $$
begin
  if new.number is null then
    new.number := public.next_number(new.organization_id, tg_argv[0]);
  end if;
  return new;
end $$;

create trigger set_number before insert on public.actions for each row execute function public.set_number('ACT');
create trigger set_number before insert on public.complaints for each row execute function public.set_number('CMP');
create trigger set_number before insert on public.holds for each row execute function public.set_number('HLD');
create trigger set_number before insert on public.lab_results for each row execute function public.set_number('LAB');
create trigger set_number before insert on public.deliveries for each row execute function public.set_number('GIN');

-- ---------------------------------------------------------------------------
-- Workflow rules enforced by the database (four eyes, decisions by permission)
-- ---------------------------------------------------------------------------
create or replace function public.guard_workflow()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people := public.current_person();
begin
  if public.is_service() then
    -- The agent may create and prepare, never decide.
    if tg_table_name = 'holds' and new.status in ('released', 'rejected', 'destroyed') and old.status is distinct from new.status then
      raise exception 'The quality agent cannot decide on held product';
    end if;
    if tg_table_name = 'actions' and new.status = 'closed' and old.status is distinct from 'closed' then
      raise exception 'The quality agent cannot close actions';
    end if;
    if tg_table_name = 'document_versions' and new.status = 'approved' and old.status is distinct from 'approved' then
      raise exception 'The quality agent cannot approve documents';
    end if;
    return new;
  end if;

  if tg_table_name = 'holds' and new.status in ('released', 'rejected', 'destroyed') and old.status is distinct from new.status then
    if not public.has_permission(new.organization_id, 'holds.decide') then
      raise exception 'Only people allowed to decide on held product can release, reject or destroy it';
    end if;
    if coalesce(trim(new.decision_note), '') = '' then
      raise exception 'A decision needs a note';
    end if;
    new.decided_by := me.full_name;
    new.decided_at := now();
  end if;

  if tg_table_name = 'actions' then
    if new.status = 'in_review' and old.status is distinct from 'in_review' then
      if coalesce(trim(new.action_taken), '') = '' then raise exception 'Describe the action taken before submitting'; end if;
      if new.food_safety and coalesce(trim(new.root_cause), '') = '' then raise exception 'Food safety actions need a root cause'; end if;
      new.submitted_by := me.full_name;
    end if;
    if new.status = 'closed' and old.status is distinct from 'closed' then
      if not public.has_permission(new.organization_id, 'actions.verify') then
        raise exception 'Only people allowed to verify can close actions';
      end if;
      if new.owner_id = me.id then raise exception 'The owner cannot verify their own action'; end if;
      if new.submitted_by = me.full_name then raise exception 'Whoever submitted the action cannot verify it'; end if;
      new.verified_by := me.full_name;
      new.closed_at := now();
    end if;
  end if;

  if tg_table_name = 'lab_results' and old.status = 'pending' and new.status <> 'pending' then
    if not public.has_permission(new.organization_id, 'lab.evaluate') then
      raise exception 'Only people allowed to evaluate lab results can do this';
    end if;
    new.evaluated_by := me.full_name;
  end if;

  if tg_table_name = 'suppliers' and new.status is distinct from old.status then
    if not public.has_permission(new.organization_id, 'suppliers.approve') then
      raise exception 'Only people allowed to approve suppliers can change their status';
    end if;
  end if;

  if tg_table_name = 'document_versions' and new.status = 'approved' and old.status is distinct from 'approved' then
    if not public.has_permission(new.organization_id, 'documents.approve') then
      raise exception 'Only approvers can approve documents';
    end if;
    if new.submitted_by = me.full_name or me.full_name = any (new.authors) then
      raise exception 'Approval needs someone other than the author';
    end if;
    if old.status <> 'in_review' then raise exception 'Only submitted versions can be approved'; end if;
    new.approved_by := me.full_name;
    new.approved_at := now();
  end if;

  if tg_table_name = 'complaints' and new.status = 'in_review' and old.status is distinct from 'in_review' then
    new.submitted_by := me.full_name;
  end if;
  if tg_table_name = 'complaints' and new.status = 'closed' and old.status is distinct from 'closed' then
    if not public.has_permission(new.organization_id, 'actions.verify') then
      raise exception 'Only people allowed to verify can close complaints';
    end if;
    if new.handler_id = me.id or new.submitted_by = me.full_name then
      raise exception 'The handler cannot close their own complaint';
    end if;
    if new.food_safety and coalesce(trim(new.root_cause), '') = '' then raise exception 'Food safety complaints need a root cause'; end if;
  end if;
  return new;
end $$;

create trigger guard_workflow before update on public.holds for each row execute function public.guard_workflow();
create trigger guard_workflow before update on public.actions for each row execute function public.guard_workflow();
create trigger guard_workflow before update on public.lab_results for each row execute function public.guard_workflow();
create trigger guard_workflow before update on public.suppliers for each row execute function public.guard_workflow();
create trigger guard_workflow before update on public.document_versions for each row execute function public.guard_workflow();
create trigger guard_workflow before update on public.complaints for each row execute function public.guard_workflow();

-- Approved and superseded document versions are immutable, apart from being superseded.
create or replace function public.protect_document_versions()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.status in ('approved', 'superseded') then
    raise exception 'Approved versions are kept for the record and cannot be deleted';
  end if;
  if tg_op = 'UPDATE' and old.status in ('approved', 'superseded') then
    if new.body is distinct from old.body or new.change_reason is distinct from old.change_reason or new.version is distinct from old.version then
      raise exception 'Approved versions cannot be changed; create a new version instead';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger protect_versions before update or delete on public.document_versions
  for each row execute function public.protect_document_versions();

-- Everyone who writes or edits a draft becomes an author; authors cannot approve it.
create or replace function public.track_authors()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if me.id is not null and new.status in ('draft', 'in_review') and (
       tg_op = 'INSERT' or new.body is distinct from old.body or new.change_reason is distinct from old.change_reason
     ) and not (me.full_name = any (new.authors)) then
    new.authors := array_append(new.authors, me.full_name);
  end if;
  return new;
end $$;
create trigger track_authors before insert or update on public.document_versions
  for each row execute function public.track_authors();

-- Timestamps and audit on every business table
do $$
declare t text;
begin
  foreach t in array array[
    'organizations','roles','people','list_items','control_points','measurements','limit_sets','suppliers',
    'lab_results','actions','complaints','holds','deliveries','equipment','tasks','documents','document_versions',
    'agent_rules','findings','agent_runs'
  ] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    if t not in ('agent_runs') then
      execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  write_perm text;
begin
  foreach t in array array[
    'roles','people','list_items','control_points','measurements','limit_sets','suppliers','lab_results',
    'actions','complaints','holds','deliveries','equipment','tasks','documents','document_versions',
    'agent_rules','findings','agent_runs'
  ] loop
    write_perm := case t
      when 'roles' then 'people.manage'
      when 'people' then 'people.manage'
      when 'list_items' then 'settings.manage'
      when 'control_points' then 'haccp.manage'
      when 'limit_sets' then 'haccp.manage'
      when 'documents' then 'documents.edit'
      when 'document_versions' then 'documents.edit'
      when 'agent_rules' then 'agent.configure'
      else 'records.edit'
    end;
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy member_read on public.%I for select to authenticated using (public.is_member(organization_id))', t);
    execute format('create policy permitted_insert on public.%I for insert to authenticated with check (public.has_permission(organization_id, %L))', t, write_perm);
    execute format('create policy permitted_update on public.%I for update to authenticated using (public.has_permission(organization_id, %L)) with check (public.has_permission(organization_id, %L))', t, write_perm, write_perm);
    execute format('create policy permitted_delete on public.%I for delete to authenticated using (public.has_permission(organization_id, %L))', t, write_perm);
  end loop;
end $$;

-- Approvers may update document versions (to approve) without draft rights.
create policy approver_update on public.document_versions for update to authenticated
  using (public.has_permission(organization_id, 'documents.approve'))
  with check (public.has_permission(organization_id, 'documents.approve'));
-- People who decide on holds, evaluate lab results or approve suppliers may update those rows.
create policy decider_update on public.holds for update to authenticated
  using (public.has_permission(organization_id, 'holds.decide')) with check (public.has_permission(organization_id, 'holds.decide'));
create policy evaluator_update on public.lab_results for update to authenticated
  using (public.has_permission(organization_id, 'lab.evaluate')) with check (public.has_permission(organization_id, 'lab.evaluate'));
create policy approver_update on public.suppliers for update to authenticated
  using (public.has_permission(organization_id, 'suppliers.approve')) with check (public.has_permission(organization_id, 'suppliers.approve'));

alter table public.organizations enable row level security;
create policy member_read on public.organizations for select to authenticated using (public.is_member(id));
create policy settings_update on public.organizations for update to authenticated
  using (public.has_permission(id, 'settings.manage')) with check (public.has_permission(id, 'settings.manage'));

alter table public.audit_log enable row level security;
create policy member_read on public.audit_log for select to authenticated using (public.is_member(organization_id));
-- No insert/update/delete policies: only the audit trigger writes, and nobody edits history.

alter table public.counters enable row level security;
-- No policies: only next_number() (security definer) touches counters.

-- Nothing is readable or writable without signing in.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- Onboarding: the first user of a new organisation becomes its administrator.
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_organization(org_name text, admin_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  org uuid;
  uid uuid := auth.uid();
  mail text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.people where user_id = uid) then raise exception 'You already belong to an organisation'; end if;
  select email into mail from auth.users where id = uid;

  insert into public.organizations (name, modules)
  values (org_name, '{"actions":true,"complaints":true,"holds":true,"lab":true,"haccp":true,"suppliers":true,"receiving":true,"equipment":true,"schedule":true,"documents":true,"reports":true,"agent":true}')
  returning id into org;

  insert into public.roles (organization_id, key, name, permissions) values
    (org, 'admin', 'Administrator', array['records.edit','actions.verify','holds.decide','lab.evaluate','suppliers.approve','documents.edit','documents.approve','haccp.manage','agent.configure','settings.manage','people.manage']),
    (org, 'quality_manager', 'Quality manager', array['records.edit','actions.verify','holds.decide','lab.evaluate','suppliers.approve','documents.edit','documents.approve','haccp.manage','agent.configure']),
    (org, 'quality_coordinator', 'Quality coordinator', array['records.edit','actions.verify','lab.evaluate','documents.edit']),
    (org, 'production', 'Production', array['records.edit']),
    (org, 'viewer', 'Viewer', array[]::text[]);

  insert into public.people (organization_id, user_id, full_name, email, role_key)
  values (org, uid, admin_name, coalesce(mail, ''), 'admin');

  insert into public.agent_rules (organization_id, rule_key, autonomy, params) values
    (org, 'lab_out_of_spec', 'prepare', '{}'),
    (org, 'lab_trend', 'signal', '{"share_of_limit":50}'),
    (org, 'ccp_deviation', 'act', '{}'),
    (org, 'ccp_missing_records', 'signal', '{}'),
    (org, 'calibration_due', 'act', '{"days_ahead":30}'),
    (org, 'supplier_certificates', 'prepare', '{"days_ahead":45}'),
    (org, 'supplier_review_due', 'act', '{"days_ahead":14}'),
    (org, 'goods_in_supplier', 'prepare', '{"days_back":7}'),
    (org, 'goods_in_certificate', 'prepare', '{"days_back":7}'),
    (org, 'actions_overdue', 'act', '{}'),
    (org, 'complaint_cluster', 'prepare', '{"days":30,"count":2}'),
    (org, 'holds_open', 'signal', '{"days":14}'),
    (org, 'document_review', 'act', '{"days_ahead":30}'),
    (org, 'documents_awaiting_approval', 'signal', '{}');

  insert into public.list_items (organization_id, list_key, value, label, sort)
  select org, l.key, lower(regexp_replace(l.label, '[^a-zA-Z0-9]+', '_', 'g')), l.label, l.sort
  from (values
    ('complaint_category', 'Foreign body', 0), ('complaint_category', 'Taste or odour', 1), ('complaint_category', 'Packaging', 2),
    ('complaint_category', 'Labelling', 3), ('complaint_category', 'Quality defect', 4), ('complaint_category', 'Allergen', 5),
    ('hold_reason', 'Lab result out of specification', 0), ('hold_reason', 'CCP deviation', 1), ('hold_reason', 'Supplier non-conformity', 2),
    ('hold_reason', 'Packaging defect', 3), ('hold_reason', 'Labelling error', 4), ('hold_reason', 'Customer complaint', 5),
    ('equipment_type', 'Thermometer', 0), ('equipment_type', 'pH meter', 1), ('equipment_type', 'Scale', 2), ('equipment_type', 'Metal detector', 3),
    ('sample_type', 'Finished product', 0), ('sample_type', 'Raw material', 1), ('sample_type', 'Environmental swab', 2), ('sample_type', 'Process water', 3),
    ('activity_type', 'Hygiene inspection', 0), ('activity_type', 'Internal audit', 1), ('activity_type', 'Glass and hard plastics check', 2),
    ('activity_type', 'Mock recall', 3), ('activity_type', 'Management review', 4), ('activity_type', 'Pest control review', 5),
    ('department', 'Production', 0), ('department', 'Packing', 1), ('department', 'Warehouse', 2), ('department', 'Quality', 3),
    ('supplier_kind', 'Raw material', 0), ('supplier_kind', 'Packaging', 1), ('supplier_kind', 'Service', 2), ('supplier_kind', 'Transport', 3)
  ) as l(key, label, sort);

  return org;
end $$;

revoke all on function public.bootstrap_organization(text, text) from anon, public;
grant execute on function public.bootstrap_organization(text, text) to authenticated;
