-- A supplier can be of several types (for example raw materials and packaging): suppliers.supplier_types
-- replaces suppliers.supplier_type. The old column is kept as it was, but is no longer read or written.
-- supplier_articles.supplier_type says which of the supplier's types an article belongs to, so an article is
-- only asked the documents of its own type. Null: follows from the supplier when only one type fits.
do $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  alter table public.suppliers add column supplier_types text[] not null default '{}';
  alter table public.supplier_articles add column supplier_type text;
  update public.suppliers set supplier_types = array[supplier_type] where supplier_type is not null;
  comment on column public.suppliers.supplier_type is 'No longer used since 0026: see supplier_types.';
  perform set_config('app.system', was_system, true);
end $$;

-- When a supplier with one type gets more types, its articles stay with the type they had
-- (the same as keepArticleType in src/domain/supplier-dossier.ts; demo mode has no database).
create or replace function public.supplier_types_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  was_system text := coalesce(current_setting('app.system', true), '');
  was text := old.supplier_types[1];
begin
  if cardinality(old.supplier_types) = 1 and cardinality(new.supplier_types) > 1 and was = any (new.supplier_types)
    and exists (select 1 from public.supplier_types t
      where t.organization_id = new.organization_id and t.key = was and t.kind = 'goods') then
    perform set_config('app.system', 'on', true);
    update public.supplier_articles set supplier_type = was
    where supplier_id = new.id and (supplier_type is null or not supplier_type = any (new.supplier_types));
    perform set_config('app.system', was_system, true);
  end if;
  return null;
end $$;

create trigger types_changed after update of supplier_types on public.suppliers
  for each row execute function public.supplier_types_changed();
