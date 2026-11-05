-- Each person chooses their own UI language (English or Dutch).
-- Null means: follow the organisation's language.
alter table public.people
  add column if not exists locale text check (locale in ('en', 'nl'));

-- Anyone signed in may change their own language, without needing people.manage.
create or replace function public.set_my_locale(new_locale text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if new_locale not in ('en', 'nl') then raise exception 'Unsupported language'; end if;
  update public.people set locale = new_locale, updated_at = now() where user_id = auth.uid();
end $$;

revoke all on function public.set_my_locale(text) from public, anon;
grant execute on function public.set_my_locale(text) to authenticated;
