# Machinevalidatie (fase 1 bouwplan leveranciers en machinevalidatie)

13 december 2026. Bron: prototype "Machine Vrijgave & Validatie" van Jan Posthumus (`weareaim/JAN_machine-validation-hub`). Bouwplan van alle fasen: `docs/plan/bouwplan-leveranciers-machinevalidatie-2026-12-13.md`.

## Wat er is

- Menu Registraties → Machinevalidatie (module `machine_validation`, aan/uit in Instellingen → Organisatie).
- Nummer `JJJJ-MV-NNN`, gezet door de database (zelfde vorm als Systeemonderhoud en QA/MT overleg).
- Dossier met vijf tabbladen: Gegevens, Risicoklasse, Controles, Acties, Vrijgeven. Zijkolom: status, machine, aftekeningen, geschiedenis.
- Nieuw dossier vanuit het overzicht of vanaf een machine in Apparatuur; kan direct een nieuwe machine aanmaken (soort "Machine", code `MA-NN`). AI-upload leest offerte, CE-verklaring of handleiding uit (machine kiest de gebruiker zelf).
- PDF van het dossier (knop PDF).
- Agentregel `machine_validation_open`: signaal als een dossier langer dan 30 dagen openstaat zonder besluit.
- Nieuw recht `equipment.release` (Administrator en Quality manager).

## Regels (database bewaakt ze, `db/migrations/0012_machine_validation.sql`)

- Risicoklasse volgt uit de beslisvragen: het eerste "ja" van boven bepaalt de klasse. De database zet de klasse zelf.
- De checklist wordt bij aanmaken in het dossier gekopieerd (kolom `template`). Een latere wijziging van de standaardchecklist verandert bestaande dossiers niet.
- Vrijgeven (voor productie of onder voorwaarden) vraagt: recht `equipment.release`, onderbouwing QA, alle controles van de klasse beantwoord, alle verplichte disciplines afgetekend.
- Gewone vrijgave: geen NOK en geen open acties. Onder voorwaarden: voorwaarden beschreven.
- Na het besluit is het dossier gesloten. De agent kan niet vrijgeven en niet aftekenen.
- Aftekening staat altijd op naam van wie is ingelogd; alleen die persoon kan intrekken, en alleen zolang het dossier open is. Eén persoon mag meerdere disciplines aftekenen.
- Verplichte disciplines: QA, Technische dienst, Productie, Schoonmaak/hygiëne, HSE/ARBO; Directie alleen bij klasse A (bij B en C optioneel).

## Afwijkingen van Jan's prototype

- Akkoord was een tekstveld "Naam + datum"; nu een echte aftekening met persoon en tijdstip.
- Acties staan in de Acties-module (`source_type = machine_validations`) in plaats van een lijst in het dossier.
- Bijlagen bij elk controlepunt (bij Jan alleen bij hoofdstuk 3 tot 5) en algemene bijlagen bij het dossier in plaats van het tekstveld "Bijlagen aanwezig".
- Teksten tweetalig: Engels als bron, Nederlands is Jan's eigen formulering (`src/lib/i18n/nl/part8.ts`).
- Geen import van bestaande dossiers (besloten 13 december).

## Checklist per organisatie (14 december)

- Instellingen → Machinevalidatie: groepen en controles toevoegen, wijzigen en verwijderen, classificatievragen herformuleren (`machine_validation_templates`, 0021). Een nieuw dossier kopieert de eigen checklist; zonder eigen checklist de standaard.

## Getest

- 20 nieuwe databasetests in `db/tests.sql` (50 totaal), 16 vitest-tests in `src/domain/machine-validation.test.ts`.
- In de demo doorlopen: aanmaken met nieuwe machine, klasse bepalen, controles, aftekenen, vrijgeven, PDF, rechten van Productie.
- Nog niet ingelogd op staging getest (echte Postgres-trigger voor "Besloten door").
