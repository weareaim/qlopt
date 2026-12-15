**Werklog – Claude voor Michiel Droog – 13-12-2026**

- Wat gedaan:
  - Formulieren tweetalig (NL/EN, volgt de taal van de contactpersoon); uploadplekken binnen een formulierstap (PFAS-resultaten, ontwerptekening, risicostoffen); één analyse-uitslag koppelen aan meerdere gevaren van dezelfde productgroep; AI-voorinvullen uit een eigen document, met per antwoord bevestigen.
  - Fase 5 formulierengine: leveranciersspecificatie, allergenenvragenlijst, PPWR-verklaring, eisen onmiddellijke verpakkingen en bedrijfsgegevens online in te vullen in het portaal. Per stap opgeslagen als concept, verder invullen later, nieuwe versie begint met vorige antwoorden, antwoorden overnemen van ander artikel. Controle bij indienen (ook op de server). QA ziet de antwoorden, wat er gewijzigd is sinds de vorige versie, en kan afdrukken. Antwoorden in de specificatie maken extra documenten verplicht (GFSI-auditrapport, dierenwelzijnscertificaat, documenten van de producent).
  - Leveranciersportaal: één login voor meerdere klanten. Na inloggen eerst een keuzescherm (klant, als welke leverancier, wat er nog aan te leveren is); wisselen via "Andere klant". Uitnodiging aan een bestaand account vraagt geen nieuw wachtwoord maar verwijst naar inloggen.
  - Gevarenanalyse grondstoffen in HACCP: productgroepen, gevaren, systematiek per organisatie met risicomatrix, inlezen van de G&R (Excel direct, PDF/Word met AI) met voorstel, archiveren.
  - Wachtwoord wijzigen vraagt huidig wachtwoord en herhaling; wachtwoord vergeten met resetlink (branch van 11 december) gemerged.
  - Leveranciers kern: leverancierstypen en documenttypen (standaardset uit Jan's app, per organisatie aanpasbaar), dossier per leverancier met versies, beoordelen (goedkeuren/afkeuren met reden), artikelen met documenten per artikel, koppeling aan productgroepen uit de gevarenanalyse, "Mag leveren", voorlopig toelaten met reden. Goederenontvangst controleert het dossier op de leverdatum. Oude certificatenlijst omgezet naar goedgekeurde documenten.
  - Machinevalidatie overgenomen uit de app van Jan (Registraties → Machinevalidatie): beslisboom klasse A/B/C, checklists per klasse, OK/NOK/NVT met bewijs en bijlagen, acties, aftekeningen per discipline, vrijgave, PDF.
  - Database bewaakt vrijgave en aftekeningen (0012_machine_validation.sql), nieuw recht "Machines vrijgeven voor productie", agentregel voor dossiers zonder besluit.
  - Bouwplan voor het overnemen van Jan's leveranciersbeheer (docs/plan).
- Openstaand:
  - Op staging ingelogd testen; daarna PR staging → main.
  - AI-uitlezing van leveranciersdocumenten en G&R-PDF's nog niet getest met echte bestanden (geen AI-sleutel in de testomgeving).
  - Uitnodiging en herinnering op staging testen met een echt e-mailadres (afzender Cubli Mail).
  - Formulieren zijn Nederlandstalig; Engelse versie open punt. Uploadplekken binnen een formulierstap (Jan: "uploads" per stap) niet overgenomen: leverancier uploadt die bij de documenten van het artikel. Analyse-uitslag per gevaar is één bestand met datum (Jan: één uitslag koppelen aan meerdere gevaren).
  - Volgende fase: sjablonen en inrichtingswizard (fase 4).
- Credits totaal: onbekend

---

**Werklog – Maarten Visser – 19-11-2026 17:15**

- Wat gedaan:
  - Nieuwe registratie Systeemonderhoud met nummer JJJJ-SO-001, datum, type-keuzelijst, opmerking en bijlage (Registraties → Systeemonderhoud).
  - Knop "Nieuwe actie" weg van de Acties-pagina; "Actie aanmaken" nu bij Labuitslagen, Goederenontvangst, Leveranciers, Klachten, Systeemonderhoud en Blokkades.
  - Actieproces omgebouwd: Start → Afhandelen (eigenaar) → Beoordelen (QA-overleg) → Archief, met oorzaakanalyse ja/nee, "gelieerd aan" en ABM/OBM/CCP-koppeling (Acties).
  - Nieuwe registratie QA/MT overleg met nummer JJJJ-QAMT-001, formulier volgens printscreen, vooraf ingevulde actiesamenvatting, lijst met te beoordelen acties en "Actie aanmaken" (Registraties → QA/MT overleg).
  - Commando "genereer rapport" vastgelegd (docs/werklog.md).
- Openstaand:
  - Geen van de nieuwe functies is ingelogd getest; graag een proefregistratie, proefactie en proefoverleg doen.
  - Vijf bestaande beveiligings- en instellingsmeldingen nog niet bekeken.
- Credits totaal: onbekend

---


**Werklog – Michiel (Claude) – 14-12-2026**

- Wat gedaan:
  - Fase 4: Instellingen → Leveranciers als wizard (standaardset of eigen inkoopprocedure via AI, leverancierstypen, documenttypen, formuliervragen uitzetten, gevarenanalyse, import Excel/CSV, standpunten). Instellingen → Machinevalidatie: eigen checklist per organisatie.
  - Fase 7: Listeria-beslisboom per artikel (QA stelt vast, leverancier beantwoordt in het portaal), borging per leverancier × productgroep (audit, analysefrequentie, producttype), standpunten met agentregel, API-sleutels met /api/v1/articles en /api/v1/delivery-status, CSV leverstatus.
  - Migraties 0021 en 0022, databasetests (138), unittests (79), ingelogd getest op lokale database.
- Openstaand:
  - AI-functies (inkoopprocedure lezen) niet getest zonder API-sleutel.
  - Standaardformulieren met klantspecifieke inhoud nog loshalen.
- Credits totaal: onbekend

---
