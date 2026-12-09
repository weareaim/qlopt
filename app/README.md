# Verity

Quality management for food producers, with a quality agent that checks every record continuously.
Working title; the product name lives in `src/app/brand.ts`.

## What is in this first version

- **Today**: one sentence on what needs attention, the agent's findings, your work and key numbers.
- **Quality agent**: 14 rules over lab results, HACCP monitoring, calibration, suppliers, goods in,
  actions, complaints, holds and documents. Each finding has its source and evidence. Per rule an
  organisation chooses how far the agent may go: signal, prepare (one-tap confirmation) or act
  (protective or administrative steps only). It never releases product, approves documents, closes
  actions or changes limits.
- **Records**: actions (CAPA with four-eyes verification), complaints, holds, lab results with
  automatic evaluation against specifications, HACCP register and monitoring, goods in, suppliers,
  equipment and calibration.
- **Plan and report**: schedule, documents with version control and four-eyes approval, monthly report.
- **Settings**: organisation and modules, people and roles, lists, specifications, agent autonomy,
  connections.
- Mobile first, English throughout.

## Run it

```bash
bun install
bun run dev          # http://localhost:8080, needs DATABASE_URL (or use the demo build)
bun run test         # agent and lab evaluation tests
bun run typecheck
bun run build        # Node server in .output/ (Cubli), start with: bun run start
bun run build:demo   # static demo in dist/client (sample data, runs on any static host)
```

### Demo mode

The demo build (`build:demo`, `VITE_DEMO=1`) runs entirely in the browser with Northfield Foods, a
fictional producer of chilled soups and sauces. Choose a person at sign-in to see each role. Data
stays in localStorage; reset it from the account menu.

### Live mode (Postgres)

One Node server and one Postgres database. Environment:

| Variable | |
|---|---|
| `DATABASE_URL` | Postgres; Cubli sets it when the database is connected |
| `AGENT_CRON_SECRET` | optional, 32+ characters: opens `POST /api/agent/run` for an extra run from outside |
| `AGENT_SCHEDULE=off` | optional: no hourly agent on this server |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | optional, one time: password for an existing login that has none |
| `IMPORT_DATA` | optional, one time: gzip+base64 JSON export, imported into an empty database |

- At start the server applies `db/migrations/*.sql` (once each, recorded in `schema_migrations`)
  and runs the quality agent every hour at minute 7 (`src/server/scheduler.ts`).
- One database user (the table owner; no extra roles needed). Row level security is forced on the
  business tables, so every user request, run in a transaction with the user's id in
  `request.jwt.claim.sub`, is checked by the policies and workflow triggers (`src/server/db.ts`,
  `db/migrations/0010_single_user_rls.sql`). The agent marks its transactions as service role.
- Sign-in: email and password (scrypt), session in an httpOnly cookie (`src/server/auth.ts`).
  Accounts are created by an administrator in Settings, People.
- Files (documents, attachments) are stored in the table `files`, read and written through
  `/api/files` with the same access rules.

Database behaviour is tested with `db/tests.sql` on an empty Postgres, as a user without extra rights (30 checks: permissions,
four eyes, tenant isolation, no anonymous access, agent limits, audit trail):

```bash
for f in db/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -f "$f" "$DATABASE_URL"; done
psql -f db/tests.sql "$DATABASE_URL" && psql -c "select * from _results where not ok" "$DATABASE_URL"
```

## Structure

```
src/
  agent/        rules (pure functions), engine (planning), run (executor), lab evaluation, tests
  app/          session, data hooks, navigation, brand, agent scheduling
  components/   ui primitives and app building blocks (page, records, detail, form, shell)
  data/         repository interface, demo store and seed, Postgres repo and server functions
  domain/       types, permissions, status labels
  modules/      one folder per module
  routes/       file routes; each only renders a module component
  server/       database, sign-in, migrations, hourly agent (server only)
db/             migrations and database tests
```

See `BUILD_GUIDE.md` for design and code conventions.
