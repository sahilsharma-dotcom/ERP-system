# Lane brief (read fully before coding)

You are one of several engineers working **in parallel** on the Pashupati Group ERP prototype
(Vite + React 18 + TS + Tailwind v4 + Zustand/localStorage mock backend). Specs:
`../ERP_User_Stories.md`, `../ERP_Prototype_Scope.md`, `../ERP_Implementation_Order.md`, `../test-cases/*.md`
(start with `../test-cases/README.md` — fixtures, standard test values, test levels).

## Process: strict TDD
1. For each story in your lane (in order): write the U and C tests from the test-case spec FIRST.
   Test names MUST start with the TC id: `it('TC-S11-03 net = gross − tare', ...)`. Run → red.
2. Implement the minimum to go green. 3. Refactor. Every TC for the story must pass.
- E (Playwright) tests: write them as `e2e/<story>.spec.ts` only if cheap; they are not run by you.
- If a TC is wrong/contradictory, keep the intent, adapt minimally, and list it under "Spec issues" in your final report.
- Run only your tests while iterating: `npx vitest run src/modules/<yours>` (cwd = `app/`). Before finishing run
  `npx vitest run` (whole suite) and `npx tsc -b --noEmit` / `npm run typecheck`; your files must have zero type errors.

## File ownership (critical — other lanes work at the same time)
- You may create/edit ONLY files under your lane's `src/modules/<module>/**` folders (listed in your prompt) and `e2e/<your stories>*.spec.ts`.
- DO NOT edit: `src/types/**` (frozen contracts), `src/store/**`, `src/lib/**`, `src/components/**`, `src/app/**`,
  `src/layouts/**`, `src/api/index.ts`, `src/api/core.ts`, `src/test/**`, `src/data/**`, `src/index.css`, config files, package.json.
  If you truly need a shared change, work around it inside your module (local helper/component) and list the request
  under "Shared change requests" in your report. Need an extra field on an entity? Use an optional field already there or
  keep a side table in `db.kv` (key prefixed with your module) — do not modify types.
- Your API surface goes in your module's `api.ts` (already composed into `api` in `src/api/index.ts`, e.g. `api.procurement.*`).
  Pattern: business logic in `service.ts`/`logic.ts` (sync, uses `transact`, `getDb`, `requireRole`), and `api.ts` wraps
  each with `apiCall(() => fn(args))` from `@/api/client` so screens get Promises.
- Registrations go in your module's `register.ts` / `register.tsx` / `register.*.tsx` (auto-discovered by `src/app/bootstrap.ts`):
  `registerRoute` (`@/app/routes.registry`), `registerNav` (`@/app/nav.registry`, groups in NAV_GROUPS), `registerSeed`
  (`@/data/seed.registry`), `registerWidget` (`@/modules/dashboard/widget.registry`), `registerApprovalType`
  (`@/modules/approvals/approval.registry`). Ids must be globally unique — prefix with your module.

## Architecture rules
- Screens (`.tsx`) never import `@/store/db` (ESLint enforced). They call `api.*` via `useApi(() => api.x.list(...), [deps])`
  (auto-refetches when the store changes) and `useAction`. Errors are `AppError {code,message}` → show with `notify` (`@/lib/notify`) or inline.
- All writes inside `transact(db => ...)` (`@/store`) — atomic, nests, rolls back on throw. `getDb()` for reads.
  Every entity has `plant`; always filter by `activePlant()` (`@/store/session`). Role checks: `requireRole('PH', ...)`.
- IDs: `newId('grn')`; document numbers: `docNumber.next(plant, 'GRN', date)` (`@/lib/docNumber`).
- Stock: ONLY via `postStockMovement` / `consumeFifo` / `getStock` / `listMovements` (`@/lib/stock`) — never push to
  `db.stockMovements` directly (an architecture test greps for it).
- Cross-module reactions: domain event bus `@/lib/events` (`emit`/`on`, sync inside the tx). Approvals: `createApproval`
  from `@/modules/approvals/service` + `registerApprovalType({type, title, tabLabel, renderDetail, onApprove, onReject})`.
- Time: `@/lib/time` (IST helpers, shifts). Formatting: `@/lib/format` (Indian grouping, ₹, kg, dates DD-MMM-YYYY).
  GST: `@/lib/gst`; GSTIN: `@/lib/gstin`; validators `@/lib/validators`. Masters: `@/modules/masters/masters.service`,
  parties: `@/modules/masters/parties.service` (also `api.masters`, `api.parties`).
- Tests: setup already fakes Date at 23-Dec-2026 10:00 IST, api delay 0, store reset to `empty` fixture, session PLX/PH.
  Helpers in `@/test/helpers`: `loadFixture(name, session?)`, `asRole(role, plant)`, `freezeTime(iso)`,
  `renderWithApp(<Page/> | '/route', {plant, role, fixture, session})` → `{...rtl, user}`.
  NOTE: the app shell (`src/app/AppRoutes.tsx`, login, sidebar, topbar) is being built concurrently by the lead.
  For C tests prefer rendering your page element directly: `renderWithApp(<ReceiptsPage/>)` (wrapped in MemoryRouter
  + providers). For pages needing route params, render `<Routes><Route path="/x/:id" element={<P/>}/></Routes>` with
  your own `MemoryRouter initialEntries` via `render` + `AppProviders` — or use `renderWithApp('/x/1')` only once AppRoutes exists.
- Fixtures: seeds via `registerSeed({id, fixture, order, build(db, ctx)})`. All dates relative to `ctx.now`. Deterministic
  (use `seededRandom` from `@/lib/utils`). Keep volume modest (whole demo < 3 MB localStorage). Your prompt says which fixture(s) you own.
- Native `<Select>` from `@/components/ui/select` preferred (testable). For charts read the `dataviz` skill guidance if available; use recharts.

## Design (must look stunning, light theme)
Use the existing kit — don't reinvent: `@/components/ui/{button,card,input,select,combobox,dialog,menu,tabs,misc}`,
`@/components/{DataTable,EmptyState,StatusChip,KpiTile,Stepper,PageHeader,FormField,ConfirmDialog,MobileActionButton}`,
print: `@/components/print/{Letterhead,PrintDocument}`. Tokens/utilities in `src/index.css`: colors `brand`, `brand-soft`,
`brand-tint`, `accent`, `ink`, `ink-2`, `muted`, `faint`, `line`, `canvas`, `surface`, `ok/warn/bad/info/violet` (+`-soft`);
classes `.card`, `.card-hover`, `.glass`, `.num` (tabular numerals), `.eyebrow`, `.brand-gradient`, `.text-gradient`,
`.skeleton`, shadows `shadow-card/lift/pop`, `animate-enter`. Fonts: `font-display` (Manrope) for headings, Inter body.
Every page: `<PageHeader>` + cards on the canvas, generous spacing (gap-6), rounded-2xl, subtle borders, tabular numbers
right-aligned, status chips, empty states with icon (lucide-react). Mobile stories (gate, shift log): big touch targets
(`MobileActionButton`, min 56px), single column under 768px (`useIsMobile` from `@/layouts/useIsMobile`).
Look at `src/components/*.tsx` and `src/components/__tests__/kit.test.tsx` to learn the APIs before writing UI.

## Data rules
Customer/dealer names generic Indian (no real brands: no Asian Paints, IFFCO, Reliance, PepsiCo, UltraTech…).
GSTINs are placeholders. Plant A = PLX (recycling), Plant B = PLM (packaging), Kashipur, Uttarakhand (state 05).

## Final report (your last message, concise)
Stories done (all TCs green) / partial (which TCs fail and why) · files created · routes & nav added · api functions ·
seeds/fixtures · Spec issues · Shared change requests · whole-suite result (pass/fail counts; note failures outside your lane but don't fix them).
