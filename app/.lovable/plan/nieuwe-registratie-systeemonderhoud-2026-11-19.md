# Nieuwe registratie: Systeemonderhoud

## Wat je krijgt
- Nieuw menu-item **Systeemonderhoud** (EN: *System maintenance*) onder **Registraties**, op desktop, de mobiele overzichtspagina en in NL/EN.
- Een lijst met alle onderhoudsregistraties en een formulier "Nieuwe registratie" met:
  - **Nummer** (automatisch, uniek): `2026-SO-001`, `2026-SO-002`, ... Elk jaar begint weer bij 001.
  - **Datum** (verplicht, standaard vandaag)
  - **Type onderhoud** (treklijst, verplicht). Waarden: Allergenentest, Directiebeoordeling, Externe audit, Hygieneronde, Incidenten(test), Interne audit, Kosher, Leveranciersaudit, Ongedierte, Overige, Recall&Traceertest, RI&E (toetsing), SKAL, Training&Opleiding, Validatie, Verificatie. Aan te passen via Instellingen → Lijsten.
  - **Opmerkingen** (kort tekstveld)
  - **Bijlage** (knop om een bestand toe te voegen, max. 25 MB; later te openen vanuit de registratie)
- Een detailpagina per registratie met wijzigingshistorie, zoals bij andere registraties.

## Toegang
- Iedereen in de organisatie mag lezen; wie registraties mag bewerken mag toevoegen/wijzigen (zelfde regel als Goederenontvangst).

## Database-wijziging (niet destructief, alleen toevoegingen)
```sql
create table public.system_maintenance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  performed_on date not null default current_date,
  maintenance_type text not null,
  note text,
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
grant select, insert, update, delete on public.system_maintenance to authenticated;
grant all on public.system_maintenance to service_role;
alter table public.system_maintenance enable row level security;
create policy member_read on public.system_maintenance for select to authenticated using (public.is_member(organization_id));
create policy permitted_insert on public.system_maintenance for insert to authenticated with check (public.has_permission(organization_id,'records.edit'));
create policy permitted_update on public.system_maintenance for update to authenticated using (public.has_permission(organization_id,'records.edit')) with check (public.has_permission(organization_id,'records.edit'));
create policy permitted_delete on public.system_maintenance for delete to authenticated using (public.has_permission(organization_id,'records.edit'));

-- Nummer: JAAR-SO-001 (eigen teller per jaar, via de bestaande tellertabel)
create or replace function public.set_maintenance_number() returns trigger
language plpgsql security definer set search_path = public as $$
declare y int := extract(year from coalesce(new.performed_on, current_date))::int; n int;
begin
  if new.number is null then
    insert into public.counters (organization_id, key, value) values (new.organization_id, 'SO-'||y, 1)
    on conflict (organization_id, key) do update set value = public.counters.value + 1 returning value into n;
    new.number := y || '-SO-' || lpad(n::text, 3, '0');
  end if;
  return new;
end $$;
revoke execute on function public.set_maintenance_number() from public, anon, authenticated;
create trigger set_number before insert on public.system_maintenance for each row execute function public.set_maintenance_number();
create trigger touch before update on public.system_maintenance for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.system_maintenance for each row execute function public.audit_row();

-- Startwaarden treklijst voor bestaande organisaties
insert into public.list_items (organization_id, list_key, value, label, sort, active)
select o.id, 'maintenance_type', v.value, v.label, v.sort, true from public.organizations o
cross join (values ('Allergenentest','Allergenentest',1),('Directiebeoordeling','Directiebeoordeling',2),('Externe audit','Externe audit',3),('Hygieneronde','Hygieneronde',4),('Incidenten(test)','Incidenten(test)',5),('Interne audit','Interne audit',6),('Kosher','Kosher',7),('Leveranciersaudit','Leveranciersaudit',8),('Ongedierte','Ongedierte',9),('Overige','Overige',10),('Recall&Traceertest','Recall&Traceertest',11),('RI&E (toetsing)','RI&E (toetsing)',12),('SKAL','SKAL',13),('Training&Opleiding','Training&Opleiding',14),('Validatie','Validatie',15),('Verificatie','Verificatie',16)) v(value,label,sort);

-- Bijlagen: in de bestaande privé-opslag, map <organisatie>/maintenance/...
create policy maintenance_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and split_part(name,'/',2) = 'maintenance'
    and public.has_permission(public.storage_org(name), 'records.edit'));
```
Lezen van bijlagen valt onder de bestaande leesregel (lid van de organisatie).

## Technisch
- Nieuwe module `src/modules/maintenance/`, routes `/maintenance` en `/maintenance/$id`, item in `RECORDS` in nav.ts, type in `domain/types.ts`, modulesleutel `maintenance`, NL-vertalingen, demo-seed.
