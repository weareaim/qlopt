create table public.qa_meetings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  meeting_date date not null default current_date,
  attendees text, opening text, action_items text, complaints text,
  maintenance text, analyses text, development text, ccp text, other text,
  status text not null default 'draft',
  archived_at timestamptz, archived_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
grant select, insert, update, delete on public.qa_meetings to authenticated;
grant all on public.qa_meetings to service_role;
alter table public.qa_meetings enable row level security;
create policy member_read on public.qa_meetings for select using (public.is_member(organization_id));
create policy permitted_insert on public.qa_meetings for insert with check (public.has_permission(organization_id, 'records.edit'));
create policy permitted_update on public.qa_meetings for update using (public.has_permission(organization_id, 'records.edit')) with check (public.has_permission(organization_id, 'records.edit'));
create policy permitted_delete on public.qa_meetings for delete using (public.has_permission(organization_id, 'records.edit'));

create or replace function public.qa_meeting_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare y int; n int; me public.people := public.current_person();
begin
  if tg_op = 'INSERT' then
    if new.number is null then
      y := extract(year from coalesce(new.meeting_date, current_date))::int;
      insert into public.counters (organization_id, key, value) values (new.organization_id, 'QAMT-'||y, 1)
      on conflict (organization_id, key) do update set value = public.counters.value + 1 returning value into n;
      new.number := y || '-QAMT-' || lpad(n::text, 3, '0');
    end if;
    new.status := 'draft';
    return new;
  end if;
  if old.status = 'archived' then raise exception 'An archived meeting cannot be changed'; end if;
  if tg_op = 'DELETE' then return old; end if;
  new.number := old.number;
  if new.status = 'archived' then
    new.archived_at := now();
    new.archived_by := coalesce(me.full_name, 'System');
  end if;
  return new;
end $$;
revoke execute on function public.qa_meeting_guard() from public, anon, authenticated;

create trigger guard before insert or update or delete on public.qa_meetings for each row execute function public.qa_meeting_guard();
create trigger touch before update on public.qa_meetings for each row execute function public.touch_updated_at();
create trigger audit after insert or update or delete on public.qa_meetings for each row execute function public.audit_row();