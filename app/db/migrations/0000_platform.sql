-- Platform layer: what Supabase used to provide, in plain Postgres.
--   * Roles anon, authenticated, service_role. The server runs each user request as "authenticated"
--     (set local role), so the row level security policies apply unchanged.
--   * auth.users and auth.sessions: logins and sessions, managed by the app server (src/server/auth.ts).
--   * auth.uid(): the signed-in user of the current transaction, set by the server with
--     set_config('request.jwt.claim.sub', <user id>, true).
-- The quality agent runs as the database owner with request.jwt.claims = {"role":"service_role"},
-- which public.is_service() recognises.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- The connecting user must be able to switch to these roles.
do $$
begin
  execute format('grant anon to %I', current_user);
  execute format('grant authenticated to %I', current_user);
  execute format('grant service_role to %I', current_user);
end $$;


create schema if not exists auth;
revoke all on schema auth from public;
grant usage on schema auth to authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(trim(email))),
  password_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table auth.sessions (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on auth.sessions (user_id);

-- auth.users and auth.sessions are only read and written by the server as owner.
revoke all on auth.users, auth.sessions from public, anon, authenticated, service_role;

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to authenticated, service_role;

grant usage on schema public to authenticated, service_role;
