# Qlopt intern

Interne CRM voor Michiel (MD), Maarten (MV) en Jan (JP). Draait los van `app/` en `site/`, met een eigen
database, op intern.qlopt-kwaliteit.nl. Importeert niets uit `app/` of `site/`; de huisstijl en de
basiscomponenten zijn gekopieerd.

## Wat er is (fase 1 en 2)

- Inloggen met wachtwoord en verplichte tweestaps (authenticator-app). Geen registratie.
- Klanten met contactpersonen (één primair contact) en een tijdlijn met notities en gebeurtenissen.
- Salesfunnel: Kans, Offerte, Deal, Afgewezen (met verplichte reden). Slepen tussen kolommen.

Volgt: taken en weekplanning, AI-verwerking van gespreksverslagen, bestanden.
Plan: Qlopt-project, `ontwikkeling/2026-12-15 plan interne CRM.md`.

## Variabelen (in Cubli)

| Naam | Waarde |
| --- | --- |
| `DATABASE_URL` | gezet door Cubli bij het koppelen van `intern-db` |
| `USERS` | `email\|Naam\|Initialen` gescheiden door `;` |
| `INITIAL_PASSWORD` | startwachtwoord (minstens 12 tekens) voor accounts zonder wachtwoord; daarna weghalen |
| `RESET_2FA` | optioneel, initialen: tweestaps opnieuw instellen (telefoon kwijt); daarna weghalen |

Eerste inlog: e-mail plus startwachtwoord, QR-code scannen, code invullen en een eigen wachtwoord kiezen.

## Lokaal

```
bun install
DATABASE_URL=postgres://… USERS="jij@x.nl|Naam|XX" INITIAL_PASSWORD=… bun run dev
bun run build && bun run test
```
