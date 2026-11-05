# Overdracht Verity, eerste versie

Gebouwd in de nacht van 4 op 5 november 2026. Werktitel "Verity", te wijzigen in `src/app/brand.ts`.

## Wat er staat

- **Basis:** TanStack Start + React 19 + Tailwind 4 + Supabase, dezelfde opzet als een nieuw Lovable-project. Mobile first, volledig Engelstalig.
- **Demomodus:** zonder database draait alles in de browser met een fictief bedrijf (Northfield Foods, gekoelde soepen en sauzen). Bij het inloggen kies je een persoon; elke rol ziet en mag iets anders.
- **Kwaliteitsagent:**
  - 14 regels, met tests.
  - Elke bevinding heeft een bron en bewijs.
  - Per regel kies je hoe ver de agent mag gaan: signaleren, voorbereiden of zelf doen.
  - Nooit zelf: product vrijgeven, documenten goedkeuren, acties sluiten, grenzen wijzigen.
- **Modules:**
  - Today
  - Agent
  - Actions (CAPA met vier ogen)
  - Complaints
  - Holds
  - Lab results (automatische toetsing)
  - HACCP
  - Goods in
  - Suppliers
  - Equipment
  - Schedule
  - Documents (versies, vier-ogengoedkeuring)
  - Reports (maandrapport)
  - Settings (organisatie, modules, mensen en rollen, lijsten, specificaties, agent, koppelingen)
- **Database:**
  - één migratie met organisatiescheiding, rechten via rollen, nummering, audittrail en workflowregels in de database;
  - 28 databasetests (`supabase/tests.sql`), alle groen;
  - onboarding via `bootstrap_organization`;
  - geplande agentrun via `/api/agent/run` met geheim uit Vault.

## Kwaliteitscontrole van deze nacht

- **Automatische checks:** 8 unittests (agent en labtoetsing) en 28 databasetests (rechten, vier ogen, organisatiescheiding, geen anonieme toegang, grenzen van de agent, audittrail) slagen. Typecheck en lint zijn schoon.
- **Onafhankelijke review:** een reviewer heeft alle hoofdworkflows met Playwright doorgeklikt, op 390 px en desktop. Gevonden: 1 kritieke fout (schermen verversten niet na een wijziging), 4 ernstige en 9 kleinere punten. De kritieke, ernstige en middelzware punten zijn opgelost en opnieuw getest. Van de kleine punten staan er nog een paar open, zie hieronder.
- **Preview:** de klikbare demo is gepubliceerd als artifact "Verity". Toont die een leeg scherm, draai dan lokaal `bun run dev`.

## Keuzes die ik zelf heb gemaakt (morgen te herzien)

1. **Volledig nieuwe code:** geen BioBandits-code, -data of -merk. Logica is opnieuw geschreven op basis van de analyse.
2. **Omgeving per klant:** de code is wel voorbereid op meerdere klanten (organization_id overal).
3. **Doelgroep:** voedselproducenten met IFS, BRCGS of FSSC.
4. **Geen echte AI-aanroepen in v1:** de agent werkt met vaste, testbare regels. Een taalmodel (documenten lezen, teksten opstellen) komt achter één interface in een volgende stap.
5. **Weg en later:** B Corp is weggelaten. Michelle (chat/spraak) komt later.

## Stand 5 november 2026

- **Code:** GitHub `weareaim/github-project-space` (main), gekoppeld aan Lovable-project "Quality AI App".
- **Database:** eigen Supabase-project `nqjygffxlhbskjlvdukt`, gekoppeld via Lovable-instellingen (geen Lovable Cloud). Migraties toegepast, inclusief `20261105000000_harden_functions_and_grants.sql` (na de Supabase-beveiligingscheck).
- **Secrets in Lovable:** `SERVICE_ROLE_KEY` (Lovable reserveert het voorvoegsel SUPABASE_) en `AGENT_CRON_SECRET`.
- **Aanmelden:** account aanmaken en organisatie opzetten kan nu in de app. Eerste organisatie: we are AIM.
- **Nog te doen:** publiceren, daarna geheim in Vault en `schedule_quality_agent` aanroepen; collega's uitnodigen (nog niet gebouwd, nu alleen via Settings → People zonder login-uitnodiging).

## Taal en thema (5 november, avond)

- **Nederlands en Engels.** Elke tekst loopt via `tr()` in `src/lib/i18n`. Engels is de brontaal en tegelijk de sleutel; het Nederlandse woordenboek staat in `src/lib/i18n/nl/`. De test `i18n.test.ts` faalt zodra een tekst geen Nederlandse vertaling heeft (`DUMP_I18N=pad npx vitest run` schrijft de ontbrekende sleutels weg).
- **Taalswitch per gebruiker.** Accountmenu (desktop), Meer-pagina (mobiel) en het aanmeldscherm. De keuze staat op de persoon (`people.locale`), anders geldt de taal van de organisatie (Instellingen, Organisatie).
- **De agent schrijft in de taal van de organisatie.** Bestaande bevindingen en ingevoerde gegevens blijven in de taal waarin ze zijn gemaakt. Standaardlijstwaarden en rolnamen worden wel vertaald getoond.
- **Migratie nog toepassen:** `supabase/migrations/20261105120000_person_locale.sql` (kolom `people.locale` en functie `set_my_locale`). Zonder deze migratie werkt de switch wel, maar wordt de keuze alleen in de browser onthouden.
- **Thema:** alles in Geist (geen serif meer), koele neutrale kleuren, kleinere afrondingen, nieuw logo-icoon.

## Accounts (5 november, avond)

- **Geen zelf aanmelden meer.** Het aanmeldscherm heeft alleen inloggen. Wie inlogt zonder actieve persoon in een organisatie, ziet "Geen toegang".
- **Login aanmaken:** Instellingen, Personen en rollen. Bij elke actieve persoon staat "Login aanmaken" of "Wachtwoord resetten". De app stelt een tijdelijk wachtwoord voor; geef dat persoonlijk door. Dit loopt via de serverroute `/api/people/login`, die controleert of de aanvrager personen mag beheren. Nodig: secret `SERVICE_ROLE_KEY` (staat er al).
- **Eigen wachtwoord wijzigen:** accountmenu (desktop) of Meer-pagina (mobiel).
- **Nog te doen in Supabase:**
  - Authentication, Sign In / Providers: "Allow new users to sign up" uitzetten. Anders kan iemand via de API nog een (lege) account aanmaken; die heeft dan geen toegang, maar het hoort dicht.
  - Migratie `20261105130000_no_self_service_orgs.sql` toepassen (zelf een organisatie starten uitzetten).
- **Let op:** het e-mailadres van een persoon met login wijzigen in Instellingen past het inlogadres niet aan.

## Handboek en slim invoeren (5 november, avond)

- **Hoofdstukken:** tabel `document_categories` (nummer, prefix, naam, omschrijving, icoon). Nieuwe organisaties krijgen 13 IFS-hoofdstukken (GEN, ORG, PRD, PRC, PRP, HRA, CCP, OPS, SUP, MSR, VAL, VER, APP). Beheer in Instellingen, Documenten.
- **Codes automatisch:** document = prefix van het hoofdstuk + volgnummer (PRP-01); een beheerder kan een bestaande code overnemen. Beheerspunten krijgen CCP n / OPRP n / PRP n, meetmiddelen prefix van de soort + nummer (TH-03).
- **Upload:** PDF, Word, Excel of afbeelding per versie (max. 25 MB), private bucket `documents` met map per organisatie. PDF en afbeeldingen in beeld, Word als leesbare weergave (mammoth), altijd downloadbaar. Goedgekeurde bestanden zijn net als tekst onveranderlijk.
- **Slim invoeren:** suggesties uit eerdere invoer (product, batch, materiaal, laboratorium, locatie, eenheid, land), batch vult product in, materiaal vult leverancier en eenheid in, product vult soort monster, laboratorium en specificatie in, standaard eigenaar en deadlines.
- **Migratie:** `20261106000000_document_categories_and_files.sql`. Code staat op branch `documenten-hoofdstukken` tot de migratie is toegepast; daarna naar `main`.

## Naar Lovable (oorspronkelijke stappen)

1. Maak in de workspace van we are AIM een nieuw, leeg Lovable-project.
2. Koppel GitHub in Lovable (Lovable maakt de repository).
3. Zet de inhoud van deze repository in die repository (ik kan dat doen zodra de repo bestaat en aan deze sessie is gekoppeld).
4. Zet in Lovable Cloud de database aan; de migraties in `supabase/migrations` worden toegepast. Controleer dat met een eerste inlog.
5. Secrets: `AGENT_CRON_SECRET` (32+ tekens). Na publicatie eenmalig: geheim in Vault zetten en `schedule_quality_agent('https://<app>')` aanroepen.

Let op: Lovable genereert zelf `src/integrations/supabase/client.ts` en `types.ts` opnieuw; dat is in orde.

## Bekende beperkingen en volgende stappen

- **Read and understood:** voor documenten nog niet opgeslagen. Hiervoor is een tabel `document_acknowledgements` nodig.
- **History-blok bij documenten:** toont alleen wijzigingen op het document, nog niet op de versies.
- **Holds:** hebben geen vier-ogenregel op het besluit (er is geen veld "geplaatst door"). Kolom `created_by` toevoegen.
- **Notities in vrije tekst:** retour- en heropen-notities worden aan de omschrijving toegevoegd. Later krijgen ze een eigen notitieveld.
- **Printknop rapport:** werkt in de app, niet in de online preview (die blokkeert printen).
- **Koppelingen nog niet gebouwd:** Exact Online, AFAS, planningsapp, labportaal en e-mail staan als "later" in Settings.
- **Vertaling:** de interface is Engels; Nederlandse vertaling nog niet uitgevoerd.
- **Ontbrekende normonderdelen uit het rapport:** incident en recall, intern auditprogramma, klanteisen, omgevingsmonitoring, voedselveiligheidscultuur. Deze zijn nog niet gebouwd.

## Controleren

```bash
bun install
bun run test        # 7 tests agent en labtoetsing
bun run typecheck
bun run dev         # demomodus
```
