-- Machine validation: the release dossier for a new, replaced, changed or moved machine.
-- Content from the prototype "Machine Vrijgave & Validatie" by Jan Posthumus (machine-validation-hub).
-- 1. The risk class (A, B or C) follows from the decision questions: the first "yes" decides. The database
--    sets it, so the class always matches the answers.
-- 2. The checklist is copied into the dossier when it is created (column template). A later change to the
--    standard checklist does not alter dossiers that already exist.
-- 3. Release is a decision: only with permission equipment.release, with a QA conclusion, all required checks
--    answered and all required disciplines signed. A plain release also needs no NOK and no open actions;
--    a release under conditions needs the conditions. After the decision the dossier is closed.
-- 4. A sign-off is always in the name of the person signed in; it cannot be changed, only withdrawn by
--    that person while the dossier is open.

create table public.machine_validations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  title text not null,
  equipment_id uuid references public.equipment(id) on delete restrict,
  template jsonb not null,
  fields jsonb not null default '{}',
  decision jsonb not null default '{}',
  risk_class text check (risk_class in ('A', 'B', 'C')),
  checks jsonb not null default '{}',
  files jsonb not null default '[]',
  status text not null default 'open' check (status in ('open', 'released', 'conditional', 'rejected')),
  go_live_on date,
  qa_conclusion text,
  release_conditions text,
  valid_for text,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
create index on public.machine_validations (organization_id, status);
create index on public.machine_validations (equipment_id);

create table public.machine_validation_signoffs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  validation_id uuid not null references public.machine_validations(id) on delete cascade,
  discipline text not null,
  person_id uuid references public.people(id) on delete set null,
  person_name text not null default '',
  note text,
  signed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (validation_id, discipline)
);
create index on public.machine_validation_signoffs (organization_id, validation_id);

do $$
declare t text;
begin
  foreach t in array array['machine_validations', 'machine_validation_signoffs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy member_read on public.%I for select using (public.is_member(organization_id))', t);
    execute format('create policy permitted_insert on public.%I for insert with check (public.has_permission(organization_id, %L))', t, 'records.edit');
    execute format('create policy permitted_update on public.%I for update using (public.has_permission(organization_id, %L)) with check (public.has_permission(organization_id, %L))', t, 'records.edit', 'records.edit');
    execute format('create policy permitted_delete on public.%I for delete using (public.has_permission(organization_id, %L))', t, 'records.edit');
    execute format('create policy system_all on public.%I using (public.is_system()) with check (public.is_system())', t);
  end loop;
end $$;

-- Attachments of a dossier and of its checks: anyone who may register records may upload them.
drop policy if exists files_upload on public.files;
create policy files_upload on public.files for insert
  with check (
    public.has_permission(organization_id, 'documents.edit')
    or (split_part(path, '/', 2) in ('maintenance', 'ai-inbox', 'machine-validation')
        and public.has_permission(organization_id, 'records.edit'))
  );

-- ---------------------------------------------------------------------------
-- Rules on the template (pure functions over the copied checklist)
-- ---------------------------------------------------------------------------

-- The class of the first question answered "yes", in the order of the template.
create or replace function public.mv_class(t jsonb, d jsonb)
returns text language sql immutable set search_path = public as $$
  select x.q->>'class'
  from jsonb_array_elements(coalesce(t->'questions', '[]')) with ordinality as x(q, n)
  where d->>(x.q->>'key') = 'true'
  order by x.n
  limit 1;
$$;

-- Whether a group or sign-off applies to a class: no "classes" list means every class.
create or replace function public.mv_applies(part jsonb, cls text)
returns boolean language sql immutable set search_path = public as $$
  select cls is not null
     and (jsonb_typeof(part->'classes') is distinct from 'array' or part->'classes' ? cls);
$$;

create or replace function public.mv_unanswered(t jsonb, c jsonb, cls text)
returns int language sql immutable set search_path = public as $$
  select count(*)::int
  from jsonb_array_elements(coalesce(t->'groups', '[]')) g, jsonb_array_elements(coalesce(g->'items', '[]')) i
  where public.mv_applies(g, cls)
    and coalesce(c->(i->>'key')->>'status', '') not in ('ok', 'nok', 'na');
$$;

create or replace function public.mv_nok(t jsonb, c jsonb, cls text)
returns int language sql immutable set search_path = public as $$
  select count(*)::int
  from jsonb_array_elements(coalesce(t->'groups', '[]')) g, jsonb_array_elements(coalesce(g->'items', '[]')) i
  where public.mv_applies(g, cls)
    and c->(i->>'key')->>'status' = 'nok';
$$;

create or replace function public.mv_missing_signoffs(v_id uuid, t jsonb, cls text)
returns int language sql stable set search_path = public as $$
  select count(*)::int
  from jsonb_array_elements(coalesce(t->'signoffs', '[]')) s
  where public.mv_applies(s, cls)
    and not exists (
      select 1 from public.machine_validation_signoffs o
      where o.validation_id = v_id and o.discipline = s->>'key'
    );
$$;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

create or replace function public.machine_validation_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  y int;
  n int;
  me public.people := public.current_person();
  open_actions int;
begin
  if tg_op = 'INSERT' then
    if new.number is null then
      y := extract(year from current_date)::int;
      insert into public.counters (organization_id, key, value) values (new.organization_id, 'MV-' || y, 1)
      on conflict (organization_id, key) do update set value = public.counters.value + 1 returning value into n;
      new.number := y || '-MV-' || lpad(n::text, 3, '0');
    end if;
    if jsonb_typeof(new.template->'questions') is distinct from 'array'
       or jsonb_typeof(new.template->'groups') is distinct from 'array' then
      raise exception 'A machine validation needs a checklist template';
    end if;
    new.status := 'open';
    new.decided_by := null;
    new.decided_at := null;
    new.risk_class := public.mv_class(new.template, new.decision);
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'open' and not public.is_system() then
      raise exception 'A decided machine validation cannot be deleted';
    end if;
    return old;
  end if;

  if old.status <> 'open' and not public.is_system() then
    raise exception 'A decided machine validation cannot be changed';
  end if;
  new.number := old.number;
  new.template := old.template;
  new.risk_class := public.mv_class(new.template, new.decision);

  if new.status <> 'open' and old.status = 'open' then
    if public.is_service() then
      raise exception 'The quality agent cannot release machines';
    end if;
    if not public.is_system() and not public.has_permission(new.organization_id, 'equipment.release') then
      raise exception 'Only people allowed to release machines can decide on a machine validation';
    end if;
    if coalesce(trim(new.qa_conclusion), '') = '' then
      raise exception 'A release decision needs the QA conclusion';
    end if;
    if new.status in ('released', 'conditional') then
      if new.risk_class is null then
        raise exception 'Determine the risk class before releasing';
      end if;
      if public.mv_unanswered(new.template, new.checks, new.risk_class) > 0 then
        raise exception 'Answer every required check before releasing';
      end if;
      if public.mv_missing_signoffs(new.id, new.template, new.risk_class) > 0 then
        raise exception 'Every required discipline signs before release';
      end if;
    end if;
    if new.status = 'released' then
      if public.mv_nok(new.template, new.checks, new.risk_class) > 0 then
        raise exception 'A check is NOK: release under conditions or not at all';
      end if;
      select count(*) into open_actions from public.actions
      where source_type = 'machine_validations' and source_id = new.id and status <> 'closed';
      if open_actions > 0 then
        raise exception 'Close the open actions or release under conditions';
      end if;
    end if;
    if new.status = 'conditional' and coalesce(trim(new.release_conditions), '') = '' then
      raise exception 'A release under conditions needs the conditions';
    end if;
    new.decided_by := coalesce(me.full_name, 'System');
    new.decided_at := now();
  elsif new.status = 'open' then
    new.decided_by := null;
    new.decided_at := null;
  end if;
  return new;
end $$;

create trigger guard before insert or update or delete on public.machine_validations
  for each row execute function public.machine_validation_guard();
create trigger touch before update on public.machine_validations
  for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.machine_validations
  for each row execute function public.audit_row();

create or replace function public.machine_validation_signoff_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people := public.current_person();
  v public.machine_validations;
begin
  if tg_op = 'UPDATE' then
    raise exception 'A sign-off cannot be changed: withdraw it and sign again';
  end if;

  if tg_op = 'DELETE' then
    select * into v from public.machine_validations where id = old.validation_id;
    -- The dossier itself is being deleted (cascade), or system work.
    if v.id is null or public.is_system() then return old; end if;
    if v.status <> 'open' then raise exception 'Sign-offs of a decided validation stay'; end if;
    if me.id is null or old.person_id is distinct from me.id then
      raise exception 'Only the person who signed can withdraw a sign-off';
    end if;
    return old;
  end if;

  select * into v from public.machine_validations where id = new.validation_id;
  if v.id is null or v.organization_id <> new.organization_id then
    raise exception 'Machine validation not found';
  end if;
  if v.status <> 'open' then raise exception 'This validation has been decided'; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(v.template->'signoffs', '[]')) s where s->>'key' = new.discipline
  ) then
    raise exception 'Unknown discipline for this validation';
  end if;
  if public.is_service() then raise exception 'The quality agent cannot sign'; end if;
  if not public.is_system() then
    if me.id is null then raise exception 'Sign in first'; end if;
    new.person_id := me.id;
    new.person_name := me.full_name;
    new.signed_at := now();
  end if;
  return new;
end $$;

create trigger guard before insert or update or delete on public.machine_validation_signoffs
  for each row execute function public.machine_validation_signoff_guard();
create trigger audit after insert or update or delete on public.machine_validation_signoffs
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Permission, module and list value for existing and new organisations
-- ---------------------------------------------------------------------------

do $$
begin
  perform set_config('app.system', 'on', true);
  update public.roles set permissions = array_append(permissions, 'equipment.release')
  where key in ('admin', 'quality_manager') and not ('equipment.release' = any (permissions));
  insert into public.list_items (organization_id, list_key, value, label, sort)
  select o.id, 'equipment_type', 'machine', 'Machine', 4
  from public.organizations o
  where not exists (
    select 1 from public.list_items l where l.organization_id = o.id and l.list_key = 'equipment_type' and l.label = 'Machine'
  );
  perform set_config('app.system', '', true);
end $$;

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
  values (org_name, '{"actions":true,"complaints":true,"holds":true,"lab":true,"haccp":true,"suppliers":true,"receiving":true,"equipment":true,"machine_validation":true,"schedule":true,"documents":true,"reports":true,"agent":true}')
  returning id into org;

  insert into public.roles (organization_id, key, name, permissions) values
    (org, 'admin', 'Administrator', array['records.edit','actions.verify','holds.decide','lab.evaluate','suppliers.approve','equipment.release','documents.edit','documents.approve','haccp.manage','agent.configure','settings.manage','people.manage']),
    (org, 'quality_manager', 'Quality manager', array['records.edit','actions.verify','holds.decide','lab.evaluate','suppliers.approve','equipment.release','documents.edit','documents.approve','haccp.manage','agent.configure']),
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
    (org, 'machine_validation_open', 'signal', '{"days":30}'),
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
    ('equipment_type', 'Machine', 4),
    ('sample_type', 'Finished product', 0), ('sample_type', 'Raw material', 1), ('sample_type', 'Environmental swab', 2), ('sample_type', 'Process water', 3),
    ('activity_type', 'Hygiene inspection', 0), ('activity_type', 'Internal audit', 1), ('activity_type', 'Glass and hard plastics check', 2),
    ('activity_type', 'Mock recall', 3), ('activity_type', 'Management review', 4), ('activity_type', 'Pest control review', 5),
    ('department', 'Production', 0), ('department', 'Packing', 1), ('department', 'Warehouse', 2), ('department', 'Quality', 3),
    ('supplier_kind', 'Raw material', 0), ('supplier_kind', 'Packaging', 1), ('supplier_kind', 'Service', 2), ('supplier_kind', 'Transport', 3)
  ) as l(key, label, sort);

  return org;
end $$;
