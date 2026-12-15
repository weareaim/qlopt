# Qlopt intern

Interne CRM voor Michiel (MD), Maarten (MV) en Jan (JP). Draait los van `app/` en `site/`, met een eigen
database, op intern.qlopt-kwaliteit.nl. Importeert niets uit `app/` of `site/`; de huisstijl en de
basiscomponenten zijn gekopieerd.

## Wat er is (fase 1 tot en met 3)

- Inloggen met het account van de Qlopt-app plus verplichte tweestaps (authenticator-app). Geen registratie.
- Klanten met contactpersonen (één primair contact) en een tijdlijn met notities en gebeurtenissen.
- Salesfunnel: Kans, Offerte, Deal, Afgewezen (met verplichte reden). Slepen tussen kolommen.

- Mijn planning (startpagina): vandaag met dagbudget, deze week, poolwerk dat nog past, uiterste datums.
- Taken met pool en Pak op, nieuw-taakformulier in vier stappen, taken en workflows op de klantpagina.
- Workflows (Offertetraject, Onboarding Qlopt): de funnel stelt ze voor bij Offerte en Deal; wacht op klant.
- Teamweek: pool-rij en een rij per persoon, slepen of tikken om te verdelen.
- Uren: optioneel bij afvinken, ook zonder taak, overzicht per week met csv.
- Instellingen: rooster per persoon, vrije dagen, workflows bewerken.

- Lijst omzetten: een geplakte lijst wordt met AI (of vaste regels zonder sleutel) taken met datum, persoon en klant; per regel controleren, dan aanmaken.

Volgt: AI-verwerking van gespreksverslagen, bestanden.
Plan: Qlopt-project, `ontwikkeling/2026-12-15 plan interne CRM.md`.

## Variabelen (in Cubli)

| Naam | Waarde |
| --- | --- |
| `DATABASE_URL` | gezet door Cubli bij het koppelen van `intern-db` |
| `USERS` | `email\|Naam\|Initialen` gescheiden door `;` |
| `APP_DB_DATABASE_URL` | gezet door Cubli bij het koppelen van `app-db`; de CRM leest alleen `auth.users.password_hash` van de accounts in `USERS` |
| `ANTROPHIC_API` | Claude API-sleutel (zelfde naam als in de app); zonder sleutel zet "Lijst omzetten" om met vaste regels |
| `INITIAL_PASSWORD` | alleen zonder app-database (lokaal): startwachtwoord, minstens 12 tekens |
| `RESET_2FA` | optioneel, initialen: tweestaps opnieuw instellen (telefoon kwijt); daarna weghalen |

Eerste inlog: e-mail en wachtwoord van de Qlopt-app, QR-code scannen, code invullen. Wachtwoord wijzigen of
vergeten gaat via de app.

## Lokaal

```
bun install
DATABASE_URL=postgres://… USERS="jij@x.nl|Naam|XX" INITIAL_PASSWORD=… bun run dev
bun run build && bun run test
```
