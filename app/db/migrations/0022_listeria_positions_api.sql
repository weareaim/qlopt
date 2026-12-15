-- Phase 7: Listeria decision tree per article, positions (QA decisions with rationale), audit and analysis
-- frequency per supplier and product group, and API keys for the ERP link (SAP or an in-between app).

-- ---------------------------------------------------------------------------
-- Listeria decision tree (NVWA handbook food microbiology, figure 1; Regulation (EC) 2073/2005)
-- ---------------------------------------------------------------------------
alter table public.supplier_articles
  add column listeria_outcome text check (listeria_outcome in
    ('not_rte', 'footnote4', 'category_1_1', 'no_growth', 'study_ok', 'not_assured')),
  add column listeria_decided_by text,
  add column listeria_decided_at timestamptz;

create table public.listeria_answers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  article_id uuid not null references public.supplier_articles(id) on delete cascade,
  question_key text not null check (question_key in ('reduction', 'heat', 'infant', 'frozen', 'no_growth', 'study')),
  value boolean not null,
  source text not null default 'qa' check (source in ('qa', 'supplier')),
  answered_by text,
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (article_id, question_key)
);

/** The outcome of the decision tree for an article; 'incomplete' when an answer is still needed. */
create or replace function public.listeria_evaluate(a public.supplier_articles)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  ans jsonb;
  q text;
  growth_blocked boolean;
begin
  select coalesce(jsonb_object_agg(question_key, value), '{}') into ans
  from public.listeria_answers where article_id = a.id;
  foreach q in array array['reduction', 'heat', 'infant'] loop
    if not ans ? q then return 'incomplete'; end if;
    if (ans ->> q)::boolean then
      return case q when 'reduction' then 'not_rte' when 'heat' then 'footnote4' else 'category_1_1' end;
    end if;
  end loop;
  growth_blocked := (a.shelf_life_days is not null and a.shelf_life_days < 5)
    or (a.ph is not null and a.ph <= 4.4)
    or (a.aw is not null and a.aw <= 0.92)
    or (a.ph is not null and a.aw is not null and a.ph <= 5.0 and a.aw <= 0.94)
    or coalesce((ans ->> 'frozen')::boolean, false)
    or coalesce((ans ->> 'no_growth')::boolean, false);
  if growth_blocked then return 'no_growth'; end if;
  if a.shelf_life_days is null then return 'incomplete'; end if;
  if not ans ? 'study' then return 'incomplete'; end if;
  return case when (ans ->> 'study')::boolean then 'study_ok' else 'not_assured' end;
end $$;

-- Deciding: QA (suppliers.approve) sets the outcome; it must be what the tree gives. Changed product
-- information (shelf life, pH, aw) makes an earlier decision void.
create or replace function public.supplier_article_listeria_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if public.is_system() then return new; end if;
  if (new.shelf_life_days, new.ph, new.aw) is distinct from (old.shelf_life_days, old.ph, old.aw) then
    new.listeria_outcome := null;
  end if;
  if new.listeria_outcome is distinct from old.listeria_outcome and new.listeria_outcome is not null then
    if me.id is null or not public.has_permission(new.organization_id, 'suppliers.approve') then
      raise exception 'Only someone who may approve suppliers decides the Listeria outcome';
    end if;
    if new.listeria_outcome <> public.listeria_evaluate(new) then
      raise exception 'The Listeria outcome does not follow from the answers';
    end if;
    new.listeria_decided_by := me.full_name;
    new.listeria_decided_at := now();
  elsif new.listeria_outcome is null then
    new.listeria_decided_by := null;
    new.listeria_decided_at := null;
  else
    new.listeria_decided_by := old.listeria_decided_by;
    new.listeria_decided_at := old.listeria_decided_at;
  end if;
  return new;
end $$;

create trigger listeria_guard before update on public.supplier_articles
  for each row execute function public.supplier_article_listeria_guard();

-- An answer: by QA (records.edit) or by the supplier in the portal (own articles, not yet decided).
-- A changed answer makes an earlier decision void.
create or replace function public.listeria_answer_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.people := public.current_person();
  contact text := public.portal_contact_name();
  art public.supplier_articles;
begin
  if tg_op = 'UPDATE' then
    new.organization_id := old.organization_id;
    new.article_id := old.article_id;
    new.question_key := old.question_key;
  end if;
  select * into art from public.supplier_articles where id = new.article_id;
  if art.id is null or art.organization_id <> new.organization_id then raise exception 'Unknown article'; end if;
  if public.is_system() then return new; end if;
  if me.id is not null then
    new.source := 'qa';
    new.answered_by := me.full_name;
  elsif contact is not null then
    if art.listeria_outcome is not null then
      raise exception 'The Listeria outcome is decided; ask your customer to reopen it';
    end if;
    new.source := 'supplier';
    new.answered_by := contact;
  end if;
  new.answered_at := now();
  return new;
end $$;

create trigger guard before insert or update on public.listeria_answers
  for each row execute function public.listeria_answer_guard();

create or replace function public.listeria_answer_reset()
returns trigger language plpgsql security definer set search_path = public as $$
declare was text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  update public.supplier_articles set listeria_outcome = null, listeria_decided_by = null, listeria_decided_at = null
  where id = coalesce(new.article_id, old.article_id) and listeria_outcome is not null;
  perform set_config('app.system', was, true);
  return null;
end $$;

create trigger reset_decision after insert or update or delete on public.listeria_answers
  for each row execute function public.listeria_answer_reset();

alter table public.listeria_answers enable row level security;
alter table public.listeria_answers force row level security;
create policy member_read on public.listeria_answers for select using (public.is_member(organization_id));
create policy permitted_write on public.listeria_answers
  using (public.has_permission(organization_id, 'records.edit'))
  with check (public.has_permission(organization_id, 'records.edit'));
create policy portal_read on public.listeria_answers for select
  using (exists (select 1 from public.supplier_articles a where a.id = article_id and a.supplier_id = public.portal_supplier()));
create policy portal_write on public.listeria_answers
  using (exists (select 1 from public.supplier_articles a where a.id = article_id and a.supplier_id = public.portal_supplier()))
  with check (organization_id = public.portal_org()
    and exists (select 1 from public.supplier_articles a where a.id = article_id and a.supplier_id = public.portal_supplier()));
create policy system_all on public.listeria_answers using (public.is_system()) with check (public.is_system());
create trigger touch before update on public.listeria_answers for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.listeria_answers for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Audit and analysis frequency per supplier and product group
-- ---------------------------------------------------------------------------
alter table public.supplier_product_groups
  add column product_type text check (product_type in ('trade', 'private_label', 'processing')),
  add column audit_on date,
  add column audit_result text check (audit_result in ('approved', 'rejected')),
  add column audit_includes_analyses boolean not null default false,
  add column auditor text,
  add column audit_notes text,
  add column frequency_decided_by text,
  add column frequency_decided_at timestamptz;

create or replace function public.supplier_group_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if tg_op = 'UPDATE' then
    new.organization_id := old.organization_id;
    new.supplier_id := old.supplier_id;
    new.product_group_id := old.product_group_id;
    if (new.analysis_frequency, new.frequency_rationale) is distinct from (old.analysis_frequency, old.frequency_rationale) then
      if new.analysis_frequency is not null and coalesce(trim(new.frequency_rationale), '') = '' then
        raise exception 'Give the rationale for the analysis frequency';
      end if;
      new.frequency_decided_by := case when new.analysis_frequency is null then null else coalesce(me.full_name, new.frequency_decided_by) end;
      new.frequency_decided_at := case when new.analysis_frequency is null then null else now() end;
    else
      new.frequency_decided_by := old.frequency_decided_by;
      new.frequency_decided_at := old.frequency_decided_at;
    end if;
  end if;
  if new.audit_result is not null and new.audit_on is null then
    raise exception 'Give the date of the audit';
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.supplier_product_groups
  for each row execute function public.supplier_group_guard();
-- Changing the link (audit, frequency) needs suppliers.approve, as set in 0016.

-- ---------------------------------------------------------------------------
-- Positions: decisions QA takes along the way, with their rationale
-- ---------------------------------------------------------------------------
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  title text not null check (length(trim(title)) > 0),
  question text,
  status text not null default 'open' check (status in ('open', 'decided')),
  value text,
  rationale text,
  decided_by text,
  decided_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key)
);

create or replace function public.position_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if tg_op = 'UPDATE' then
    new.organization_id := old.organization_id;
    new.key := old.key;
  end if;
  if new.status = 'decided' then
    if coalesce(trim(new.value), '') = '' then raise exception 'A decided position needs its decision'; end if;
    if tg_op = 'INSERT' or old.status <> 'decided' or new.value is distinct from old.value or new.rationale is distinct from old.rationale then
      new.decided_by := coalesce(me.full_name, new.decided_by);
      new.decided_at := now();
    else
      new.decided_by := old.decided_by;
      new.decided_at := old.decided_at;
    end if;
  else
    new.decided_by := null;
    new.decided_at := null;
  end if;
  return new;
end $$;

create trigger guard before insert or update on public.positions
  for each row execute function public.position_guard();
alter table public.positions enable row level security;
alter table public.positions force row level security;
create policy member_read on public.positions for select using (public.is_member(organization_id));
create policy permitted_insert on public.positions for insert with check (public.has_permission(organization_id, 'suppliers.approve'));
create policy permitted_update on public.positions for update
  using (public.has_permission(organization_id, 'suppliers.approve'))
  with check (public.has_permission(organization_id, 'suppliers.approve'));
create policy system_all on public.positions using (public.is_system()) with check (public.is_system());
create trigger touch before update on public.positions for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.positions for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- API keys for the ERP link: only the hash is stored; the key is shown once.
-- ---------------------------------------------------------------------------
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  prefix text not null unique,
  hash text not null,
  created_by text,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.api_key_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if public.is_system() then return new; end if;
  if tg_op = 'INSERT' then
    new.created_by := me.full_name;
    new.last_used_at := null;
    new.revoked_at := null;
    return new;
  end if;
  -- Only revoking (once); a key never changes otherwise.
  if old.revoked_at is not null then raise exception 'This key is revoked'; end if;
  new.organization_id := old.organization_id;
  new.name := old.name;
  new.prefix := old.prefix;
  new.hash := old.hash;
  new.created_by := old.created_by;
  new.last_used_at := old.last_used_at;
  new.revoked_at := case when new.revoked_at is null then null else now() end;
  return new;
end $$;

create trigger guard before insert or update on public.api_keys
  for each row execute function public.api_key_guard();
alter table public.api_keys enable row level security;
alter table public.api_keys force row level security;
create policy permitted_read on public.api_keys for select using (public.has_permission(organization_id, 'settings.manage'));
create policy permitted_insert on public.api_keys for insert with check (public.has_permission(organization_id, 'settings.manage'));
create policy permitted_update on public.api_keys for update
  using (public.has_permission(organization_id, 'settings.manage'))
  with check (public.has_permission(organization_id, 'settings.manage'));
create policy system_all on public.api_keys using (public.is_system()) with check (public.is_system());
create trigger touch before update on public.api_keys for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.api_keys for each row execute function public.audit_row();
