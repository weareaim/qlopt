-- Taken, pool, workflows, rooster en uren (fase 3, naar de AIM.book-module, ingekort voor drie gebruikers).

-- Rooster: uren per weekdag (ma t/m vr). Standaard vrijdag 8 uur, per persoon aan te passen.
alter table users add column hours numeric(4, 1)[] not null default '{0,0,0,0,8}'
  check (array_length(hours, 1) = 5);

create table days_off (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  date date not null,
  note text,
  unique (user_id, date)
);

create table workflow_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  -- Wanneer de funnel voorstelt om hem te starten.
  trigger text not null default 'handmatig' check (trigger in ('handmatig', 'offerte', 'deal')),
  internal_days int not null default 30 check (internal_days between 1 and 365),
  -- Uit: alle taken krijgen de deadline van de run, alleen de volgorde blijft.
  step_deadlines boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table workflow_steps (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references workflow_templates(id) on delete cascade,
  position int not null,
  title text not null check (length(trim(title)) > 0),
  days_after_start int not null default 0 check (days_after_start between 0 and 365),
  estimate_minutes int check (estimate_minutes between 0 and 6000),
  -- eigenaar = eigenaar van de klant, pool = niemand, of een vaste gebruiker.
  assign_to text not null default 'eigenaar',
  unique (template_id, position)
);

create table workflow_runs (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references workflow_templates(id),
  name text not null,
  company_id uuid not null references companies(id) on delete cascade,
  deal_id uuid references deals(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'wacht_op_klant', 'afgerond', 'gestopt')),
  started_at timestamptz not null default now(),
  started_by uuid references users(id),
  deadline date not null,
  hard_deadline date,
  finished_at timestamptz
);
create index on workflow_runs (company_id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  notes text,
  company_id uuid references companies(id) on delete cascade,
  deal_id uuid references deals(id) on delete set null,
  run_id uuid references workflow_runs(id) on delete cascade,
  step_position int,
  assignee_id uuid references users(id),
  planned_on date,
  deadline date,
  priority text not null default 'normaal' check (priority in ('laag', 'normaal', 'hoog')),
  status text not null default 'open' check (status in ('open', 'klaar')),
  estimate_minutes int check (estimate_minutes between 0 and 6000),
  picked_up_at timestamptz,
  done_at timestamptz,
  done_by uuid references users(id),
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'klaar') = (done_at is not null))
);
create index on tasks (status, assignee_id);
create index on tasks (company_id);
create index on tasks (run_id);

create table time_entries (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references tasks(id) on delete set null,
  company_id uuid references companies(id) on delete set null,
  user_id uuid not null references users(id),
  date date not null default current_date,
  minutes int not null check (minutes between 1 and 1440),
  note text,
  created_at timestamptz not null default now()
);
create index on time_entries (date);

-- Startsjablonen. Stappen van de onboarding zijn een voorstel; MV en JP vullen ze aan.
with t as (
  insert into workflow_templates (name, trigger, internal_days) values ('Offertetraject', 'offerte', 21) returning id
)
insert into workflow_steps (template_id, position, title, days_after_start, estimate_minutes, assign_to)
select t.id, s.position, s.title, s.days, s.est, 'eigenaar' from t, (values
  (1, 'Offerte opstellen', 2, 90),
  (2, 'Offerte versturen en toelichten', 3, 30),
  (3, 'Nabellen offerte', 10, 15),
  (4, 'Tweede keer nabellen', 17, 15)
) as s(position, title, days, est);

with t as (
  insert into workflow_templates (name, trigger, internal_days) values ('Onboarding Qlopt', 'deal', 90) returning id
)
insert into workflow_steps (template_id, position, title, days_after_start, estimate_minutes, assign_to)
select t.id, s.position, s.title, s.days, s.est, 'eigenaar' from t, (values
  (1, 'Kick-off plannen en voorbereiden', 5, 120),
  (2, 'Organisatie en gebruikers aanmaken', 10, 60),
  (3, 'Modules inrichten met de klant', 30, 480),
  (4, 'Bestaande documenten en data overzetten', 45, 480),
  (5, 'Training gebruikers', 60, 240),
  (6, 'Eerste interne audit samen', 80, 240),
  (7, 'Evaluatie en overdracht', 90, 60)
) as s(position, title, days, est);
