# Actie-proces aanpassen

## Wat je gaat zien

**Start (iedereen, bij aanmaken)**
- Bovenaan: **Komt van** en **Referentie**. Die zijn al ingevuld vanuit de registratie en kun je niet wijzigen.
- **Wat moet er gebeuren**: dit wordt een groter tekstvak.
- Het veld **Achtergrond** verdwijnt.
- **Oorzaakanalyse nodig?** Ja/Nee.
- **Actie gelieerd aan een ABM/OBM/CCP?** Ja/Nee. Bij Ja kies je het punt uit de lijst met HACCP-beheerspunten.
- **Actie gelieerd aan**: Kwaliteit, Voedselveiligheid of Overige. Dit vervangt de schakelaar "Raakt voedselveiligheid".
- Eigenaar en streefdatum blijven zoals ze zijn.

**Afhandelen (alleen de eigenaar)**
- Alles wat bij Start is ingevuld, is zichtbaar maar niet meer te bewerken.
- Oorzaakanalyse **Ja**: drie velden, namelijk Oorzaak, Genomen actie en Preventieve actie. Alle drie zijn verplicht.
- Oorzaakanalyse **Nee**: alleen Genomen actie.
- Met de knop **Indienen voor QA-overleg** gaat de actie naar de volgende stap.

**Beoordelen in QA-overleg**
- Iemand met beoordelingsrecht keurt de actie goed (naar Archief) of stuurt hem terug naar Afhandelen, met een notitie. De eigenaar mag zijn eigen actie niet beoordelen; dat is nu ook al zo.

**Archief**
- De actie is afgesloten en alleen nog te lezen.

De statusnamen in de lijst worden: Afhandelen, Beoordelen (QA-overleg) en Archief.

## Database (alleen toevoegingen, niet destructief)

```sql
alter table public.actions
  add column root_cause_required boolean not null default false,
  add column related_to text,
  add column control_point_id uuid references public.control_points(id) on delete set null;

-- bestaande acties: oude voedselveiligheid-vlag overnemen
update public.actions set root_cause_required = food_safety,
  related_to = case when food_safety then 'food_safety' else null end;
```

Daarnaast wordt de bestaande controleregel (guard_workflow) aangepast:
- Indienen vereist een oorzaak en een preventieve actie als `root_cause_required` aan staat. Nu hangt dat af van `food_safety`.
- Alleen de eigenaar mag een actie indienen voor beoordeling. Dit is nieuw.
- Velden uit de Start-stap kunnen na het aanmaken niet meer gewijzigd worden: omschrijving, oorsprong, oorzaakanalyse, gelieerd aan en ABM/OBM/CCP. Dit is nieuw.

De kolom `food_safety` blijft bestaan, zodat er niets verloren gaat. De app gebruikt hem alleen niet meer.

## Aannames
- "ABM/OBM/CCP" = de HACCP-beheerspunten die nu als CCP/OPRP/PRP zijn vastgelegd. De lijst is op dit moment leeg.
- Eigenaar en streefdatum blijven gewoon verplicht bij Start.
