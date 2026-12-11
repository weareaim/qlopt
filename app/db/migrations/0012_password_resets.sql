-- Password reset by email ("forgot password").
-- The link in the mail carries a random token; the database keeps only its SHA-256 hash.
-- A token works once, for 60 minutes. A new request or a successful reset removes the user's other tokens.
create table auth.password_resets (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on auth.password_resets (user_id);
