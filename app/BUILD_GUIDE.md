# Build guide (conventions for every module)

Stack: TanStack Start (file routes in `src/routes`), React 19, Tailwind 4, Postgres (server functions, `src/server`) or demo store.
Language: everything in the UI is English, sentence case, plain verbs. No em dashes in copy.

## Design
- Minimal, calm, chic. Porcelain background, white panels with hairline borders, spruce green primary.
- Tokens in `src/styles.css`: `bg-background`, `bg-surface`, `text-foreground`, `text-muted`, `text-faint`,
  `border-line`, `border-line-strong`, `text-primary`, `bg-primary-tint`, status `good|warn|bad` (+ `-tint`).
- Page titles use the serif via `PageHeader`. Do not use the serif anywhere else except big numbers.
- Lists are rows (`RecordList` + `RecordRow`), not card grids. No shadows, no gradients, no uppercase labels,
  no monospace, no arrows in button text. Separate meta parts with commas, not middle dots.
- Mobile first: design at 390 px wide first. Tables become rows on phones. Touch targets >= 40 px.
- Status always as `StatusPill` with the maps in `src/domain/status.ts`.

## Building blocks (use these, do not re-invent)
- `src/components/app/page.tsx`: `Page`, `PageHeader` (title, description, actions, back), `Section`, `Panel`, `EmptyState`, `Loading`, `NotFound`.
- `src/components/app/records.tsx`: `ListToolbar` (filter chips + search), `RecordList`, `RecordRow`, `useFilteredRows`.
- `src/components/app/detail.tsx`: `DetailLayout` (main + side), `Facts`, `SideBlock`, `SourceLink`, `AuditTrail`.
- `src/components/app/form.tsx`: `FormSheet` with `FieldDef[]` (text, date, number, textarea, select, switch), `FormFields`, `validate`.
- `src/components/ui/*`: `Button` (primary, secondary, ghost, quiet, danger; sm, md, lg), `Input`, `Textarea`, `NativeSelect`, `Field`, `Switch`, `Sheet`, `Tabs`, `StatusPill`, `StatusDot`, `Dropdown*`.
- Data: `src/app/data.ts`: `useRows(table, {eq, order})`, `useRow(table, id)`, `useTable(table)` -> `{insert, update, remove}` (mutateAsync), `useListOptions(listKey)`, `usePeople()` -> `{people, nameOf, options}`.
- Session: `useReadySession()` -> `{ me, organization, can(permission), actor, repo, demo }`.
- Helpers: `src/lib/format.ts` (`formatDate`, `formatShortDate`, `formatDateTime`, `dueLabel`, `daysFromToday`, `today`, `ago`).
- Types: `src/domain/types.ts`. Permissions: `src/domain/permissions.ts`.
- Reference implementation: `src/modules/actions/actions.tsx` (list, filters, create sheet, detail with workflow, four-eyes verification, audit trail). Copy its structure.

## Rules
- Respect permissions: hide create/edit buttons without `records.edit`; decisions need their own permission
  (`holds.decide`, `lab.evaluate`, `suppliers.approve`, `documents.approve`, `haccp.manage`, `settings.manage`, `people.manage`, `agent.configure`).
- Four-eyes: approvals and verifications by someone other than the author/owner.
- Never let code or AI release product or approve documents automatically.
- Every change goes through the repo (`useTable`), which writes the audit trail.
- Route files in `src/routes` only render a module component; logic lives in `src/modules/<name>/`.
