-- Repeats the backfill of 0012 for organisations that arrived after it ran (for example through the
-- one-time data import on an empty database, which runs after the migrations). Safe to run more than once.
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
