# Qlopt: werkafspraken

## Branches

- `main` = productie (qlopt-kwaliteit.nl). Alleen Michiel pusht en merget naar `main`.
- `staging` = testomgeving op Cubli. Elke push naar `staging` zet de staging-omgeving automatisch live.
- Werk nooit direct op `main`. Begin altijd vanaf de laatste `staging`:
  `git fetch origin && git switch staging && git pull`
- Klein werk mag direct op `staging`. Groter werk op een eigen branch (`feature/<onderwerp>`), daarna mergen naar `staging`.
- Naar productie gaat het via een pull request van `staging` naar `main`, dat Michiel beoordeelt en merget.

## Structuur

- `site/`: website. `app/`: kwaliteitssoftware. `intern/`: interne CRM voor MD, MV en JP. Losse projecten met eigen `package.json` en database.
- `app/`, `site/` en `intern/` importeren niets uit elkaar: de software moet los te leveren zijn.
- Lees `docs/MIGRATIE.md` voor de stand van de migratie weg van Lovable en Supabase.

## Voor je pusht

- In de map waar je iets wijzigde: `bun run build` en `bun run test` moeten slagen.
- Geen secrets of `.env`-bestanden in git. Variabelen staan in Cubli.
- Commitberichten in het Nederlands, kort en concreet.
