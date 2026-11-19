# QA/MT overleg

## Wat je gaat zien

Onder **Registraties** komt een nieuw item: **QA/MT overleg**. Het gaat om een lijst met vergaderingen en een knop om een nieuw overleg te starten.

**Nummer**: dit wordt automatisch toegekend, bijvoorbeeld **2026-QAMT-001**. Elk jaar begint de telling opnieuw bij 001. Een schuine streep in een nummer werkt slecht in links en bestandsnamen, daarom staat er QAMT.

**Formulier** (zoals op je printscreen):
- Datum vergadering
- Aanwezig
- Daarna tekstvakken met de voorbeeldtekst uit je printscreen als hulptekst:
  - Opening en goedkeuring
  - Actiepunten
  - VSR / Klachten
  - Systeemonderhoud
  - Analyses
  - Product/Proces ontwikkeling
  - CCP beheersing
  - W.v.t.t.k.
- Onderaan twee knoppen: **Sla (tussentijds) op** en **Archiveer**. Een gearchiveerd overleg kun je alleen nog lezen.

**Actiepunten, vooraf ingevuld**: bij een nieuw overleg staat in het veld Actiepunten al een samenvatting van alle acties die sinds de datum van het vorige overleg zijn aangemaakt. Per actie staan erin: nummer, omschrijving, status en eigenaar. Je kunt die tekst daarna zelf aanpassen.

**Rapportage**: naast het formulier staat een overzicht van alle acties in de fase **Beoordelen (QA-overleg)**. Elke actie is aan te klikken, zodat je hem tijdens de vergadering kunt goedkeuren of terugsturen.

**Actie aanmaken**: een overleg heeft de knop **Actie aanmaken**. Bij die actie staat "Komt van: QA/MT overleg" met het nummer van het overleg als referentie.

## Database (alleen toevoegingen, niet destructief)

```sql
create table public.qa_meetings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text,
  meeting_date date not null default current_date,
  attendees text, opening text, action_items text, complaints text,
  maintenance text, analyses text, development text, ccp text, other text,
  status text not null default 'draft',   -- draft | archived
  archived_at timestamptz, archived_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, number)
);
grant select, insert, update, delete on public.qa_meetings to authenticated;
grant all on public.qa_meetings to service_role;
alter table public.qa_meetings enable row level security;
-- lezen: leden van de organisatie; aanmaken/wijzigen/verwijderen: recht 'records.edit'
-- (zelfde regels als Systeemonderhoud)

-- nummer YYYY-QAMT-NNN per jaar opnieuw bij 001 (via bestaande teller-tabel)
-- trigger: gearchiveerd overleg kan niet meer gewijzigd of verwijderd worden
-- bestaande triggers voor wijzigingsgeschiedenis en 'bijgewerkt op'
```

## Aannames
- Archiveren mag iedereen met bewerkrecht.
- "Vorige vergadering" is het meest recente andere overleg, op vergaderdatum. Is er geen vorig overleg, dan komen er alle acties van de afgelopen 3 maanden in.
- Alleen Nederlandse en Engelse labels, zoals in de rest van de app.
