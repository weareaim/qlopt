-- Platform layer: what Supabase used to provide, in plain Postgres with ONE database user
-- (hosting such as Cubli gives the app a single user that cannot create roles).
--   * auth.users and auth.sessions: logins and sessions, managed by the app server (src/server/auth.ts).
--   * auth.uid(): the signed-in user of the current transaction, set by the server with
--     set_config('request.jwt.claim.sub', <user id>, true).
-- Row level security is forced on the business tables (0010_single_user_rls.sql), so the policies
-- apply to the app's own database user too. The quality agent marks its transactions as service
-- role (request.jwt.claims = {"role":"service_role"}); server housekeeping marks them app.system = on.
create schema if not exists auth;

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

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
