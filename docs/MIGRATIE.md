# Migratie: Lovable en Supabase eruit, naar Cubli

Stand 9 december 2026.

## Uitgangssituatie

- **Site** (`site/`): TanStack Start, geen backend. Contactformulier en auditklaar-scan openen een `mailto:` naar hallo@qlopt.nl.
- **App** (`app/`): TanStack Start + Supabase.
  - Database: 9 migraties, 25 tabellen, 24 triggers, 26 RLS-policies, 28 databasetests (`supabase/tests.sql`).
  - Auth: Supabase Auth (`auth.uid()` in 5 functies/policies, `people.user_id` verwijst naar `auth.users`).
  - Bestanden: Supabase Storage, bucket `documents` (upload en signed URL in `src/data/supabase-repo.ts`).
  - Agent: elk uur via `pg_cron` + `pg_net`, geheim in Supabase Vault, roept `/api/agent/run` aan.
  - Datatoegang loopt via de `Repo`-interface (`src/data/repo.ts`); `SupabaseRepo` is 94 regels. De modules praten alleen met `Repo`.
- **Beide**: build via `@lovable.dev/vite-tanstack-config` met nitro-target Cloudflare. Moet naar een Node-server voor Cubli.
- **Cubli**: project `qlopt-kwaliteit.nl`, nog geen services. Postgres-databases `site` (`svc_7cuirz6h4xykiq89`) en `app` (`svc_fkxyvkpi8fp4awne`) aangemaakt op 9 december. Het domein staat niet bij Cubli: DNS-records zetten bij de huidige registrar.

## Fase 1: Lovable eruit, site live

- Beide projecten: `@lovable.dev/vite-tanstack-config` vervangen door een eigen `vite.config.ts` (tanstackStart, react, tailwind, tsconfig-paths, nitro met preset `node-server`).
- Lovable-restanten weg: `.lovable/`, `src/lib/lovable-error-reporting.ts`, componentTagger.
- Site als service `site` op Cubli, gekoppeld aan GitHub-map `site/`, database `site` koppelen (nu nog ongebruikt; bedoeld voor aanvragen en scanresultaten).
- Domein qlopt-kwaliteit.nl aan service `site`, records bij registrar.

## Fase 2: Supabase eruit (app)

- **Database:** migraties omzetten naar gewone Postgres. `auth.uid()` wordt `app.current_user_id()`, dat `current_setting('app.user_id')` leest. De server zet per transactie `set local app.user_id`. Zo blijven de RLS-policies, triggers en de 28 tests vrijwel ongewijzigd.
- **Datatoegang:** de browser praat niet meer direct met de database. `SupabaseRepo` wordt `PgRepo` achter TanStack server functions, met `postgres` (postgres.js). De `Repo`-interface blijft, dus de modules veranderen niet. Aan te passen: `src/app/session.tsx`, `src/routes/api/people/login.ts`, `src/routes/api/agent/run.ts`.
- **Auth:** Better Auth met eigen tabellen in database `app` (e-mail + wachtwoord; uitnodigen collega's later). `people.user_id` gaat naar de nieuwe gebruikerstabel.
- **Bestanden:** [KEUZE: S3-compatibele objectopslag in de EU, of opslag op de Cubli-server].
- **Agent:** `pg_cron`/`pg_net`/Vault vervalt. Elk uur een aanroep van `/api/agent/run` met `AGENT_CRON_SECRET` uit de Cubli-variabelen. [KEUZE: geplande taak op Cubli, of n8n].
- **Data:** [KEUZE: huidige Supabase-data overzetten met de Cubli-import, of leeg starten]. Supabase-gebruikers gaan niet mee: opnieuw aanmaken.
- **Demomodus** (`bun run build:demo`, zonder database) blijft bestaan.

## Fase 3: /app onder het domein

- App bouwen met basispad `/app` (router `basepath`, Vite `base`).
- [KEUZE: route `/app` via de site-server door naar service `app`, of subdomein app.qlopt-kwaliteit.nl.] Te controleren bij Cubli of routering op pad tussen twee services binnen één project kan.
- Link "Inloggen" in de header van de site naar `/app`.

## Fase 4: afronden

- Oude repo's archiveren, Lovable-projecten en Supabase-project `nqjygffxlhbskjlvdukt` opzeggen na controle.
- Supabase-databasewachtwoord resetten na de dataverhuizing.
