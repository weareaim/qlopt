-- Phase 4: everything a customer sets for itself, on top of the standard set.
--   form_settings: per standard form, the questions this organisation does not ask (hidden field keys).
--   machine_validation_templates: the organisation's own checklist for machine validation; new dossiers copy it.
-- Supplier types and document types were already per organisation (0016); suppliers.approve may change them.

create table public.form_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  form_key text not null,
  hidden text[] not null default '{}',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, form_key)
);

create table public.machine_validation_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  template jsonb not null check (jsonb_typeof(template) = 'object' and template ? 'groups' and template ? 'questions'),
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.setup_row_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if tg_op = 'UPDATE' then new.organization_id := old.organization_id; end if;
  new.updated_by := coalesce(me.full_name, new.updated_by);
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['form_settings', 'machine_validation_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy member_read on public.%I for select using (public.is_member(organization_id))', t);
    execute format('create trigger guard before insert or update on public.%I for each row execute function public.setup_row_guard()', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    execute format('create policy system_all on public.%I using (public.is_system()) with check (public.is_system())', t);
  end loop;
end $$;

create policy permitted_write on public.form_settings
  using (public.has_permission(organization_id, 'suppliers.approve'))
  with check (public.has_permission(organization_id, 'suppliers.approve'));
-- The supplier portal reads which questions its customer does not ask.
create policy portal_read on public.form_settings for select using (organization_id = public.portal_org());

create policy permitted_write on public.machine_validation_templates
  using (public.has_permission(organization_id, 'equipment.release'))
  with check (public.has_permission(organization_id, 'equipment.release'));
