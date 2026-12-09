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
bun run dev          # http://localhost:5173, demo mode when no Supabase is configured
bun run test         # agent and lab evaluation tests
bun run typecheck
bun run build        # production build (Lovable / Cloudflare via nitro)
bun run build:demo   # static demo in dist/client (sample data, runs on any static host)
```

### Demo mode

Without `VITE_SUPABASE_URL` the app runs entirely in the browser with Northfield Foods, a fictional
producer of chilled soups and sauces. Choose a person at sign-in to see each role. Data stays in
localStorage; reset it from the account menu.

### Supabase mode

1. Apply `supabase/migrations/*` (Lovable Cloud does this when the files are in the repository).
2. Public configuration lives in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Server secrets:
   `SERVICE_ROLE_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) and `AGENT_CRON_SECRET` (32+ characters).
3. The first user chooses "Create an account" on the sign-in screen, then sets up the organisation
   (this calls `bootstrap_organization`); they become admin.
4. Schedule the agent: store the secret in Vault and call `schedule_quality_agent('https://your-app')`
   (see `supabase/migrations/20261104000100_agent_schedule.sql`).

Database behaviour is tested with `supabase/tests.sql` on a plain Postgres with
`supabase/test-auth-stub.sql` (28 checks: permissions, four eyes, tenant isolation, no anonymous
access, agent limits, audit trail).

## Structure

```
src/
  agent/        rules (pure functions), engine (planning), run (executor), lab evaluation, tests
  app/          session, data hooks, navigation, brand, agent scheduling
  components/   ui primitives and app building blocks (page, records, detail, form, shell)
  data/         repository interface, demo store and seed, Supabase implementation
  domain/       types, permissions, status labels
  modules/      one folder per module
  routes/       file routes; each only renders a module component
supabase/       migrations and database tests
```

See `BUILD_GUIDE.md` for design and code conventions.
