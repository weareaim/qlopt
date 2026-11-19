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

create policy maintenance_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and split_part(name,'/',2) = 'maintenance'
    and public.has_permission(public.storage_org(name), 'records.edit'));