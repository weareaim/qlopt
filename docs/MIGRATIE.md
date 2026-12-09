# Migratie: Lovable en Supabase eruit, naar Cubli

Stand 9 december 2026, eind van de dag: fase 1, 2 en 3 uitgevoerd (zie "Uitgevoerd" onderaan).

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
- **Bestanden:** op de schijf van service `app` op Cubli (besloten 9 december). Downloads via een server-route met rechtencheck in plaats van signed URLs. Bestaande bestanden uit bucket `documents` eenmalig kopiëren.
- **Agent:** `pg_cron`/`pg_net`/Vault vervalt. Elk uur een aanroep van `/api/agent/run` met `AGENT_CRON_SECRET` uit de Cubli-variabelen. Timer in de Node-server van de app (besloten 9 december).
- **Data:** overzetten (besloten 9 december). Volgorde: Cubli-import (`move_from_supabase`) neemt de tabellen in schema `public` over zonder RLS en zonder verwijzingen naar `auth.users`; daarna één omzetmigratie die `app.current_user_id()`, de policies en de Better Auth-tabellen toevoegt. Supabase-logins gaan niet mee: gebruikers opnieuw aanmaken en koppelen aan hun bestaande `people`-rij op e-mailadres.
- **Demomodus** (`bun run build:demo`, zonder database) blijft bestaan.

## Fase 3: app op subdomein

- Besloten 9 december: subdomein **app.qlopt-kwaliteit.nl**. Service `app` in hetzelfde Cubli-project, bouwt uit map `app/`; het subdomein komt op die service. Geen basispad `/app` nodig.
- Link "Inloggen" in de header van de site naar https://app.qlopt-kwaliteit.nl.

## Fase 4: afronden

- Oude repo's archiveren, Lovable-projecten en Supabase-project `nqjygffxlhbskjlvdukt` opzeggen na controle.
- Supabase-databasewachtwoord resetten na de dataverhuizing.

## Uitgevoerd (9 december)

Afwijkingen van het plan hierboven, met reden:

- **Auth:** geen Better Auth maar een eigen, kleine implementatie in `app/src/server/auth.ts`: e-mail en wachtwoord (scrypt), sessietoken in een httpOnly-cookie, alleen de hash in de database, maximaal 10 mislukte pogingen per e-mailadres per kwartier. Minder afhankelijkheden, en de tabellen (`auth.users`, `auth.sessions`) passen op de bestaande koppeling `people.user_id`.
- **Database:** `auth.uid()` blijft bestaan (schema `auth`, leest `request.jwt.claim.sub`), dus de Supabase-migraties zijn vrijwel letterlijk overgenomen in `app/db/migrations/`; pg_cron, pg_net, Supabase Storage en de API-rollen zijn eruit. De Cubli-databasegebruiker mag geen rollen aanmaken, dus de app werkt met één gebruiker: RLS is afgedwongen (`force row level security`) en lidmaatschap staat in `memberships`, bijgehouden door triggers (`0010_single_user_rls.sql`). Alle 30 databasetests (`app/db/tests.sql`) slagen als gebruiker zonder extra rechten.
- **Bestanden:** in de tabel `files` in database `app`, niet op de schijf van de service. Cubli geeft een eigen app geen blijvende schijf: bestanden op de container zouden bij elke deploy verdwijnen. In de database worden ze meegebackupt. Bij de verhuizing stonden er nog geen bestanden in Supabase.
- **Data:** niet via `move_from_supabase` maar via een eenmalige export (variabele `IMPORT_DATA`), zodat de Supabase-gebruikers met hun eigen id overkomen en de koppeling met `people` intact blijft. Geïmporteerd: 1 organisatie, 5 rollen, 4 personen, 50 lijstwaarden, 13 hoofdstukken, 14 agentregels, auditlog (101) en de losse registraties.
- **Agent:** timer in de Node-server, elk uur op minuut 7. `/api/agent/run` blijft bestaan voor een extra run van buitenaf (met `AGENT_CRON_SECRET`).

Nog te doen (fase 4): Supabase-project `nqjygffxlhbskjlvdukt` en het Lovable-project opzeggen na controle, oude repo's archiveren.
