# Bouwplan: leveranciersbeheer en machinevalidatie in Qlopt

13 december 2026. Bron: forks `weareaim/JAN_leveranciersbeheer` en `weareaim/JAN_machine-validation-hub` (apps van Jan Posthumus). Alle functies van Jan gaan over. Techniek, design en UX van Qlopt zijn leidend. Jan werkt na de integratie verder in deze repo, op een eigen branch.

**Stand:** fase 1 (machinevalidatie) en fase 2 (gevarenanalyse grondstoffen) gebouwd. Volgorde daarna (besloten 13 december): 3 kern leveranciers, 6 portaal (eerst uploaden), 5 formulieren, dan 4, 7, 8. Bestanden blijven voorlopig in de database op Cubli.

## 1. Uitgangspunten

**Qlopt is leidend in**
- Stack: TanStack Start, `Repo`-laag (`PgRepo` en `DemoRepo`), server functions, Postgres op Cubli.
- Data: `organization_id` op elke tabel, RLS met `has_permission`, `audit_row` als logboek, nummering via `counters`, archiveren in plaats van verwijderen waar records auditbewijs zijn. Beslisregels in een database-trigger, dezelfde regels als pure functie voor het scherm.
- Bestanden: tabel `files` in de database, download via server-route met rechtencheck.
- Documentanalyse: bestaande AI-upload (`/api/extract`, `ai_extractions`, profielen in `src/domain/ai-extract.ts`). Vervangt Jan's regex-herkenning (`herkennen.ts`, `bronnen-scan.ts`, `inkoopprocedure.ts`, `leverancierslijst.ts`). Beslisvelden vult de AI nooit in (`neverFill`).
- UI: `Page`, `PageHeader`, `Section`, `DetailLayout`, `SideBlock`, `FormSheet`, `StatusPill`, Qlopt-huisstijl. Jan's schermindeling is alleen de functionele bron.
- Taal: `tr()` met Engels als bron en Nederlands in `src/lib/i18n/nl`. Medewerkers "je", leveranciers "u".
- Acties via `actions` (`source_type`), signalen via agentregels, taken via `tasks`.
- Demomodus: elke nieuwe tabel krijgt demodata in `seed.ts`.
- Werkwijze: per fase een `feature/`-branch vanaf `staging`; `bun run build`, `bun run test` en `db/tests.sql` groen; Michiel merget naar `main`.

**Van Jan letterlijk over (pure bestanden, aangepast aan Qlopt-types)**
- Machinevalidatie: `lib/dossier.ts` en `test/dossier-rules.test.ts` (gedaan).
- Leveranciers: `beleid.ts` (route, mag leveren), `risico.ts` (systematiek), `documenten.ts` (dossierstatus, OF-groepen), `listeria.ts` (beslisboom), `koppelen.ts` (namen matchen), en de inhoud van `bedrijfsgegevens.ts`, `specificatie.ts`, `allergenen.ts`, `ppwr.ts`, `eisen-verpakkingen.ts`.
- Sleutels van vragen, gevaren en controlepunten veranderen nooit: antwoorden verwijzen ernaar.

## 2. Sjablonen, instellingenwizard en superadmin

- Per organisatie instelbaar: leverancierstypen, documenttypen, formulieren, risicosystematiek, checklist machinevalidatie.
- Een sjabloonset wordt bij inrichten gekopieerd naar de organisatie (niet verwezen). Machinevalidatie doet dit al per dossier (kolom `template`).
- Nu: de standaardset staat in code (`src/domain/machine-validation.ts`, later `src/domain/templates/`). Jan's inhoud zonder klantnaam en zonder RP01-nummering in de teksten.
- Fase 8: superadmin met platformtabel `templates` en sjabloonbeheer. De vorm van de data blijft gelijk.
- Inrichtingswizard Leveranciers (Instellingen):
  1. Startpunt: sjabloonset, of eigen inkoopprocedure uploaden (AI stelt leverancierstypen en documenten voor).
  2. Leverancierstypen (goederen/dienst, wel of geen productgroepen).
  3. Documenttypen per leverancierstype: per leverancier of per artikel, geldigheid, verplicht, OF-groep, voorwaarde, kopje.
  4. Formulieren aan/uit per documenttype.
  5. Risicosystematiek: schaal, drempels midden/hoog, welke uitkomsten via de leverancier geborgd worden.
  6. Leveranciers en artikelen inlezen.

## 3. Formulierengine

- Declaratieve definitie (JSON) met Jan's veldsoorten: tekst, getal, datum, e-mail, telefoon, keuze, meerkeuze, verklaring, bijlage, info, matrix, stappen. Voorwaarden als data: `{ veld, is | bevat | niet, waarde }`.
- Jan's vijf formulieren als standaardsjabloon: bedrijfsgegevens, leveranciersspecificatie, allergenen, PPWR, eisen onmiddellijke verpakkingen.
- Jan's gedrag blijft: concept per stap, live tonen/verbergen, controle bij indienen, indienen = documentversie, nieuwe versie vooraf ingevuld (verklaringen opnieuw aanvinken), overnemen van ander artikel, QA-weergave, afdrukken.
- AI-voorinvullen uit een geüpload document; de leverancier bevestigt elk voorstel.

## 4. Functie-inventaris leveranciersbeheer

| Functie bij Jan | In Qlopt |
|---|---|
| Risicoregister: productgroepen en gevaren | HACCP-module, onderdeel "Gevarenanalyse grondstoffen"; `product_groups`, `hazards` |
| Risicosystematiek per klant | Instelling per organisatie; uitkomst automatisch, handmatig te overschrijven met reden |
| G&R grondstoffen uploaden | Import in HACCP: Excel direct, PDF/Word via AI; voorstel, dan bevestigen; nooit verwijderen |
| Leverancierstypen | `supplier_types`, wizard stap 2 |
| Documenttypen (scope, geldigheid, OF-groep, voorwaarde, kopje) | `supplier_document_types`, wizard stap 3; voorwaarde algemeen (antwoord in formulier) |
| Leveranciersgegevens, extern nummer, inactief, importnotities | `suppliers` uitbreiden; risico laag/middel/hoog van Qlopt blijft |
| Uitzondering: voorlopig toelaten | Status "voorwaardelijk" met reden (klant, agent, schaarste) en toelichting |
| Leverancier × productgroep (producttype, audit, analysefrequentie) | `supplier_product_groups` |
| Mag leveren (IB64) | `domain/suppliers/policy.ts`; voedt status, goederenontvangst en agent |
| Certificaten als lijst (Qlopt nu) | Omzetten naar documenten met versies |
| Documenten met versies en beoordeling | `supplier_documents` + `files`; AI leest schema, uitgever, geldig-tot; QA beslist |
| Dossierstatus | Leveranciersdetail en filter in het overzicht |
| Dossier inlezen (zip) | Bulkupload: AI stelt documenttype en artikel voor, QA bevestigt |
| Artikelen (THT, pH, aw, EAN, verpakkingsniveau) | `supplier_articles`, artikeldetail |
| Listeria-beslisboom per artikel | Artikeldetail; vaststellen vraagt `suppliers.approve` |
| Standpunten | `supplier_standpoints`; open standpunt = taak voor QA |
| Online formulieren met concept | Formulierengine, `form_drafts` |
| Snel starten (KvK, enquête, website) | AI-upload; website lezen via server met Jan's beveiliging tegen interne adressen |
| Leveranciersportaal en accounts | Rol `supplier`, `/portaal`, RLS op `supplier_id`; uitnodigen per e-mail via Cubli |
| Herinneringen | Agentregel bij ontbrekend of verlopend document |
| Excel-import leveranciers en artikelen | Importwizard met kolomkeuze; kleurregels optioneel per organisatie |
| Inkoopprocedure inlezen | Wizard stap 1 via AI |
| SAP-koppeling en exports | Instellingen → Koppelingen; API-sleutel per organisatie, gehasht |
| Koppeling HACCP-app via API | Vervalt: één app |

## 5. Fasering

1. **Machinevalidatie.** Gedaan (13 december).
2. **Gevarenanalyse grondstoffen in HACCP.** Gedaan (13 december).
3. **Leveranciers kern.** Gedaan (13 december).
4. **Sjablonen en inrichtingswizard** (ook checklist machinevalidatie per organisatie). Gedaan (14 december).
5. **Formulierengine en formulieren.** Gedaan (14 december), tweetalig.
6. **Leveranciersportaal**, afsluiten met beveiligingsreview. Uploaden, uitnodigen en herinneringen gedaan (13 december); snel starten volgt met de formulierengine.
7. **Listeria, standpunten, SAP-koppeling.** Gedaan (14 december): /api/v1/articles, /api/v1/delivery-status, CSV leverstatus.
8. **Superadmin.**

## 6. Open punten

1. Leveranciersformulieren ook in het Engels (en Duits)?
2. Afzenderadres voor uitnodigingen en herinneringen.
