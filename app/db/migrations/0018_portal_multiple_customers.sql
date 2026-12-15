-- One login for a supplier that delivers to several Qlopt customers (or as several suppliers of one).
-- A login may now be the contact of several suppliers. The portal works on one of them at a time: the
-- server sets app.portal_contact per transaction to the contact chosen on the choice screen, and the
-- helpers only answer when that contact belongs to the signed-in login. Without a choice: no access.

alter table public.supplier_contacts drop constraint supplier_contacts_user_id_key;
alter table public.supplier_contacts add constraint supplier_contacts_user_supplier unique (user_id, supplier_id);
-- One address may be the contact of two suppliers of the same customer (one company, two names).
alter table public.supplier_contacts drop constraint supplier_contacts_organization_id_email_key;
alter table public.supplier_contacts add constraint supplier_contacts_supplier_email unique (supplier_id, email);

alter table public.portal_access drop constraint portal_access_pkey;
alter table public.portal_access add primary key (contact_id);
create index portal_access_user on public.portal_access (user_id);

create or replace function public.portal_contact()
returns uuid language sql stable as $$
  select nullif(current_setting('app.portal_contact', true), '')::uuid;
$$;

create or replace function public.portal_supplier()
returns uuid language sql stable security definer set search_path = public as $$
  select supplier_id from public.portal_access where user_id = auth.uid() and contact_id = public.portal_contact();
$$;

create or replace function public.portal_org()
returns uuid language sql stable security definer set search_path = public as $$
  select organization_id from public.portal_access where user_id = auth.uid() and contact_id = public.portal_contact();
$$;

create or replace function public.portal_contact_name()
returns text language sql stable security definer set search_path = public as $$
  select full_name from public.portal_access where user_id = auth.uid() and contact_id = public.portal_contact();
$$;

create or replace function public.portal_access_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    delete from public.portal_access where contact_id = old.id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.active and new.user_id is not null then
    insert into public.portal_access (user_id, organization_id, supplier_id, contact_id, full_name)
    values (new.user_id, new.organization_id, new.supplier_id, new.id, new.full_name);
  end if;
  return null;
end $$;

-- The choice screen: every active link of the signed-in login, with customer and supplier name.
-- Names come from tables whose policies need a chosen contact, so this reads them as system
-- (only for the login's own links, and restores the setting).
create or replace function public.portal_choices()
returns table (contact_id uuid, organization_id uuid, organization_name text, supplier_id uuid, supplier_name text)
language plpgsql volatile security definer set search_path = public as $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  return query
    select a.contact_id, a.organization_id, o.name, a.supplier_id, s.name
    from public.portal_access a
    join public.organizations o on o.id = a.organization_id
    join public.suppliers s on s.id = a.supplier_id
    where a.user_id = auth.uid()
    order by o.name, s.name;
  perform set_config('app.system', was_system, true);
end $$;
