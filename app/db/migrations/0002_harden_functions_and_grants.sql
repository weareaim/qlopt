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
-- Policy helpers: signed-in users only (RLS evaluates them as the caller).


-- Table access: RLS decides per row; the audit trail is read-only, counters are internal.
