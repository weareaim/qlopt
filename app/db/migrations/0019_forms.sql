-- Online forms (phase 5): a document type can be filled in online with a form (supplier_document_types.form,
-- a key of src/domain/forms). The supplier fills it in step by step in the portal; each step is kept as a
-- draft (form_drafts), and submitting adds a document version with the answers (supplier_documents.form_data).
-- Company and contact details live on the supplier (suppliers.profile); a contact may change only that.
-- The portal may read the product groups and hazards of its customer, for the hazards in the specification.

alter table public.supplier_document_types add column form text;
-- As system: the tables have forced RLS, also for the owner that runs migrations.
do $$
begin
  perform set_config('app.system', 'on', true);
  update public.supplier_document_types set form = case key
      when 'supplier_specification' then 'supplier_specification'
      when 'allergen_declaration' then 'allergens'
      when 'packaging_requirements' then 'packaging_requirements'
      when 'ppwr_doc' then 'ppwr'
    end
    where form is null and key in ('supplier_specification', 'allergen_declaration', 'packaging_requirements', 'ppwr_doc');
  perform set_config('app.system', '', true);
end $$;

create table public.form_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  type_key text not null,
  article_id uuid references public.supplier_articles(id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  step int not null default 0 check (step >= 0),
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index form_drafts_slot on public.form_drafts
  (supplier_id, type_key, coalesce(article_id, '00000000-0000-0000-0000-000000000000'::uuid));

create or replace function public.form_draft_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.people := public.current_person();
begin
  if tg_op = 'UPDATE' then
    new.organization_id := old.organization_id;
    new.supplier_id := old.supplier_id;
    new.type_key := old.type_key;
    new.article_id := old.article_id;
  end if;
  if not exists (select 1 from public.suppliers s where s.id = new.supplier_id and s.organization_id = new.organization_id) then
    raise exception 'Supplier of another organisation';
  end if;
  if new.article_id is not null and not exists
    (select 1 from public.supplier_articles a where a.id = new.article_id and a.supplier_id = new.supplier_id) then
    raise exception 'Article of another supplier';
  end if;
  new.updated_by := coalesce(me.full_name, public.portal_contact_name(), new.updated_by);
  return new;
end $$;

create trigger guard before insert or update on public.form_drafts
  for each row execute function public.form_draft_guard();
create trigger touch before update on public.form_drafts for each row execute function public.touch_updated_at();

alter table public.form_drafts enable row level security;
alter table public.form_drafts force row level security;
create policy member_read on public.form_drafts for select using (public.is_member(organization_id));
create policy permitted_write on public.form_drafts
  using (public.has_permission(organization_id, 'records.edit'))
  with check (public.has_permission(organization_id, 'records.edit'));
create policy portal_all on public.form_drafts
  using (supplier_id = public.portal_supplier())
  with check (supplier_id = public.portal_supplier() and organization_id = public.portal_org());
create policy system_all on public.form_drafts using (public.is_system()) with check (public.is_system());

-- The hazards the specification asks about.
create policy portal_read on public.product_groups for select using (organization_id = public.portal_org());
create policy portal_read on public.hazards for select using (organization_id = public.portal_org());
create policy portal_read on public.supplier_product_groups for select using (supplier_id = public.portal_supplier());

-- A contact changes the company details of its own supplier, and nothing else of it.
create policy portal_update on public.suppliers for update
  using (id = public.portal_supplier()) with check (id = public.portal_supplier());

create or replace function public.supplier_portal_profile_only()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_system() or public.current_person() is not null or public.portal_contact_name() is null then
    return new;
  end if;
  if jsonb_typeof(new.profile) <> 'object' then raise exception 'Company details must be an object'; end if;
  return jsonb_populate_record(old, jsonb_build_object('profile', new.profile));
end $$;

-- Runs before the other update triggers of suppliers (they fire in name order).
create trigger aa_portal_profile_only before update on public.suppliers
  for each row execute function public.supplier_portal_profile_only();
