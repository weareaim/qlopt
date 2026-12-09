-- Hardening after the Supabase security advisor, and explicit grants
-- (newer Supabase projects no longer grant table access to API roles by default).

-- Fixed search_path on all functions.
alter function public.is_service() set search_path = public;
alter function public.touch_updated_at() set search_path = public;
alter function public.protect_document_versions() set search_path = public;

-- Numbering runs as definer so next_number() can be closed to API callers.
create or replace function public.set_number()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.number is null then
    new.number := public.next_number(new.organization_id, tg_argv[0]);
  end if;
  return new;
end $$;

-- Trigger and internal helpers are not callable through the API.
revoke execute on function public.audit_row(), public.guard_workflow(), public.track_authors(), public.set_number(),
  public.touch_updated_at(), public.protect_document_versions(), public.current_person(),
  public.next_number(uuid, text) from public, anon, authenticated;
-- Policy helpers: signed-in users only (RLS evaluates them as the caller).
revoke execute on function public.is_member(uuid), public.has_permission(uuid, text), public.is_service() from public, anon;
grant execute on function public.is_member(uuid), public.has_permission(uuid, text), public.is_service() to authenticated, service_role;

-- pg_net outside the public schema.
drop extension if exists pg_net;
create extension pg_net with schema extensions;

-- Table access: RLS decides per row; the audit trail is read-only, counters are internal.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
revoke all on public.counters from authenticated;
grant all on all tables in schema public to service_role;
revoke all on all tables in schema public from anon;
