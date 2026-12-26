-- The quality manual follows the Qlopt example handbook (Handboek Qlopt, revised 14 December 2026):
-- 11 chapters with their own codes instead of the 13 IFS chapters of 0005.
--   01 IN Inleiding en normen            07 PP Primaire processen
--   02 OL Organisatie en leiderschap     08 BO Bedrijfsvoering en ondersteuning
--   03 AD Assortiment en dienstverlening 09 IV Incidenten en verbetering
--   04 PO Procesoverzichten              10 VW Validatie en wijzigingsbeheer
--   05 BV Basisvoorwaarden               11 MV Monitoring en verificatie
--   06 RB Risicobeoordeling
-- Names and descriptions are English and shown translated (src/domain/document-categories.ts).
-- The documents of the example handbook are added per organisation at server start
-- (src/server/handbook-setup.ts); organizations.handbook_installed_at records that it was done.

alter table public.organizations add column handbook_installed_at timestamptz;

create or replace function public.handbook_chapters()
returns table (number int, prefix text, name text, description text, icon text)
language sql immutable set search_path = public as $$
  values
    (1, 'IN', 'Introduction and standards', 'Contents, legislation, definitions and references to the standards', 'book-open'),
    (2, 'OL', 'Organisation and leadership', 'Company, policy, structure, responsibilities and management review', 'building'),
    (3, 'AD', 'Product range and services', 'Description of products and services', 'package'),
    (4, 'PO', 'Process overviews', 'Site plan and process flow diagrams', 'workflow'),
    (5, 'BV', 'Prerequisites', 'Basic conditions for hygienic production', 'shield-check'),
    (6, 'RB', 'Risk assessment', 'Hazard and risk analyses', 'triangle-alert'),
    (7, 'PP', 'Primary processes', 'Purchasing, sales, receipt, storage, production and dispatch', 'factory'),
    (8, 'BO', 'Operations and support', 'Hygiene, cleaning, pest control, allergens, maintenance, measuring equipment and staff', 'wrench'),
    (9, 'IV', 'Incidents and improvement', 'Corrective actions, traceability, complaints, recall and food defence', 'clipboard-check'),
    (10, 'VW', 'Validation and change management', 'Validation of control measures and product and process development', 'badge-check'),
    (11, 'MV', 'Monitoring and verification', 'Verification, internal audits, supplier assessment and product verification', 'search-check')
$$;

-- New organisations get the 11 chapters.
create or replace function public.seed_document_categories(org uuid)
returns void language plpgsql security definer set search_path = public as $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  insert into public.document_categories (organization_id, number, prefix, name, description, icon)
  select org, c.number, c.prefix, c.name, c.description, c.icon from public.handbook_chapters() c
  where not exists (select 1 from public.document_categories d where d.organization_id = org);
  perform set_config('app.system', was_system, true);
end $$;

-- Existing organisations: each old chapter becomes its new counterpart, so documents stay where they are.
-- Specific control measures (CCP) joins Risk assessment, Appendices (APP) joins Introduction.
-- Chapters an organisation added itself keep their name and code and come after the 11.
do $$
declare
  org uuid;
  c record;
  old_prefix text;
  target uuid;
begin
  perform set_config('app.system', 'on', true);
  for org in select id from public.organizations loop
    -- Free the numbers 1 to 11 first (number is unique per organisation).
    update public.document_categories set number = number + 1000 where organization_id = org;
    for c in select * from public.handbook_chapters() loop
      old_prefix := case c.prefix
        when 'IN' then 'GEN' when 'OL' then 'ORG' when 'AD' then 'PRD' when 'PO' then 'PRC'
        when 'BV' then 'PRP' when 'RB' then 'HRA' when 'PP' then 'OPS' when 'BO' then 'SUP'
        when 'IV' then 'MSR' when 'VW' then 'VAL' when 'MV' then 'VER' end;
      select id into target from public.document_categories
        where organization_id = org and prefix in (c.prefix, old_prefix)
        order by (prefix = c.prefix) desc limit 1;
      if target is null then
        insert into public.document_categories (organization_id, number, prefix, name, description, icon)
        values (org, c.number, c.prefix, c.name, c.description, c.icon);
      else
        update public.document_categories
        set number = c.number, prefix = c.prefix, name = c.name, description = c.description, icon = c.icon, active = true
        where id = target;
      end if;
    end loop;
    -- The two chapters without a counterpart hand over their documents and go.
    update public.documents d set category_id = (
        select id from public.document_categories where organization_id = org and prefix = 'RB')
      where d.organization_id = org and d.category_id in (
        select id from public.document_categories where organization_id = org and prefix = 'CCP');
    update public.documents d set category_id = (
        select id from public.document_categories where organization_id = org and prefix = 'IN')
      where d.organization_id = org and d.category_id in (
        select id from public.document_categories where organization_id = org and prefix = 'APP');
    delete from public.document_categories where organization_id = org and prefix in ('CCP', 'APP');
    -- Own chapters: numbered after the 11, in their old order.
    update public.document_categories t set number = 11 + r.n
    from (
      select id, row_number() over (order by number) as n from public.document_categories
      where organization_id = org and number > 1000
    ) r
    where t.id = r.id;
  end loop;
  perform set_config('app.system', '', true);
end $$;
