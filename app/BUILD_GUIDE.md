# Build guide (conventions for every module)

Stack: TanStack Start (file routes in `src/routes`), React 19, Tailwind 4, Postgres (server functions, `src/server`) or demo store.
Language: everything in the UI is English, sentence case, plain verbs. No em dashes in copy.

## Design (Qlopt huisstijl, see the project doc "Qlopt huisstijl")
- Calm and expert: mint page background, white panels with thin borders, petrol for brand, links and primary buttons.
  Amber only in the dot of the wordmark; never as text or as an accent elsewhere.
- Tokens in `src/styles.css`: `bg-background` (mint), `bg-surface`, `text-foreground` (ink), `text-muted`, `text-faint`,
  `border-line`, `border-line-strong`, `text-primary` (petrol), `bg-primary-tint`, status `good|warn|bad` (+ `-tint`).
  Every text colour meets WCAG AA on mint and white; keep it that way.
- Type: Sora for page titles (`font-display`, via `PageHeader`), section headings (`font-heading`) and big numbers.
  Inter for everything else. No monospace: codes use Inter with tabular figures (`num`).
- Brand: `Wordmark` (woordmerk with amber dot, `inverted` on petrol) and `AppIcon` ("Q." tile) in
  `src/components/app/wordmark.tsx`. Never redraw the logo. Name and slogan live in `src/app/brand.ts`.
- Lists are rows (`RecordList` + `RecordRow`), not card grids. No gradients, no uppercase labels, no arrows in
  button text. Separate meta parts with commas, not middle dots. Shadows only on floating layers (menus, toasts).
- Mobile first: design at 390 px wide first. Tables become rows on phones. Touch targets >= 40 px.
- Status always as `StatusPill` with the maps in `src/domain/status.ts`. Never colour alone: pair with text.
- Interaction: every list loads with `Loading` (skeleton rows), every page with `PageLoading`. Number fields use
  `DecimalInput` (accepts 4,5 and 4.5). Reversible actions get an Undo in the toast instead of a confirmation.
  Show read-only text, not disabled empty fields, to people who may not edit.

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
