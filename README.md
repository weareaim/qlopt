# Qlopt

Eén repo voor de Qlopt-website en de Qlopt-software. Twee losse projecten, elk met een eigen `package.json`, build en database.

| Map | Wat | Adres | Database (Cubli) |
|---|---|---|---|
| `site/` | Marketingsite | qlopt-kwaliteit.nl | `site` |
| `app/` | Kwaliteitssoftware (los te verkopen pakket) | app.qlopt-kwaliteit.nl | `app` |

- `app/` mag niets importeren uit `site/` en omgekeerd: de software moet zonder de site te leveren zijn.
- Hosting: Cubli-project `qlopt-kwaliteit.nl` (`prj_jzsa8zifyp84uev9`).
- Historie: beide oude repo's zijn met volledige historie samengevoegd (`weareaim/q-alina-website` in `site/`, `weareaim/github-project-space` in `app/`).
- Migratieplan (weg van Lovable en Supabase): `docs/MIGRATIE.md`.

## Lokaal draaien

```sh
cd site && bun install && bun run dev
cd app && bun install && bun run dev
```
