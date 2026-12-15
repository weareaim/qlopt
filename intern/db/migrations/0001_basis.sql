-- Interne CRM van Qlopt (MD, MV, JP): accounts, klanten, contactpersonen, kansen en tijdlijn.
create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  initials text not null unique,
  password_hash text,
  -- Na inloggen met het startwachtwoord moet de gebruiker een eigen wachtwoord kiezen.
  must_change_password boolean not null default true,
  -- Tweestaps (TOTP). pending = aangeboden bij de eerste inlog, wordt actief na een juiste code.
  totp_secret text,
  totp_pending text,
  totp_last_step bigint,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on sessions (user_id);

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  website text,
  sector text,
  city text,
  source text,
  owner_id uuid references users(id),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on companies (lower(name));

create table contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  role text,
  email text,
  phone text,
  linkedin text,
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on contacts (company_id);
-- Eén primair contact per klant.
create unique index contacts_one_primary on contacts (company_id) where is_primary;

create table deals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  stage text not null default 'kans' check (stage in ('kans', 'offerte', 'deal', 'afgewezen')),
  amount_once numeric(12, 2),
  amount_monthly numeric(12, 2),
  expected_date date,
  owner_id uuid references users(id),
  lost_reason text,
  position double precision not null default 0,
  stage_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint afgewezen_met_reden check (stage <> 'afgewezen' or length(trim(coalesce(lost_reason, ''))) > 0)
);
create index on deals (company_id);
create index on deals (stage, position);

-- Tijdlijn per klant: notities van gebruikers en gebeurtenissen (statuswissel, nieuwe kans).
create table timeline (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  deal_id uuid references deals(id) on delete set null,
  user_id uuid references users(id),
  kind text not null check (kind in ('notitie', 'gebeurtenis')),
  text text not null,
  created_at timestamptz not null default now()
);
create index on timeline (company_id, created_at desc);
