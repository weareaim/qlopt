**Werklog – Claude voor Michiel Droog – 13-12-2026**

- Wat gedaan:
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
  - Volgende fase: formulierengine (online invullen van specificatie, allergenen, PPWR).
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

