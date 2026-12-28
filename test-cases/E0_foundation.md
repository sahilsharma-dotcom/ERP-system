# Test Cases: E0 Foundation

Conventions: [README.md](README.md)

---

## S-00 · Walking skeleton

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S00-01 | C | 1 | Render `/` with no session | The login screen shows a logo placeholder and two plant cards: "Pashupati Polytex — Recycling, Kashipur" and "Pashupati Laminators — Packaging, Kashipur" |
| TC-S00-02 | C | 2 | Click the Polytex card | Redirected to `/dashboard`. The top bar shows "Pashupati Polytex", the role switcher, the approvals bell showing **0**, and the user menu has "Reset demo data" |
| TC-S00-03 | C | 1 | Go straight to `/dashboard` with no session | Redirected to the login screen |
| TC-S00-04 | C | 3 | Open the role switcher | Exactly 8 roles listed: Plant Head, Gate Security, Weighbridge Operator, Purchase Officer, Shift Supervisor, QC Inspector, Store Keeper, Sales / Dispatch |
| TC-S00-05 | C | 3 | Register 2 test routes (`/a` with roles [PH], `/b` with roles [GS]). Switch the role to GS | The sidebar shows `/b` and hides `/a` |
| TC-S00-06 | C | 3 | Logged in as GS, go to `/a` by URL | A "Not available for your role" page is shown, not the screen |
| TC-S00-07 | C | 4 | Switch the plant from Polytex to Laminators in the top bar | The top bar shows "Pashupati Laminators". The store's `activePlant` = `PLM`. `window.location` was not reloaded (spy on `location.reload`, which is not called) |
| TC-S00-08 | C | 5 | Dashboard placeholder with the seed `hello = "Namaste PLX"` | The screen shows "Namaste PLX", fetched through `api.system.hello()` (spy confirms the call) |
| TC-S00-09 | U | 5 | `api.system.hello()` in plant PLM | Returns that plant's seeded value, not PLX's |
| TC-S00-10 | E | 6 | Log in as Polytex / Purchase Officer, then reload the page | Still logged in as Polytex / Purchase Officer |
| TC-S00-11 | E | 6 | Change a store value (test hook), then click Reset demo data and confirm | localStorage is cleared and re-seeded. The value is back to the seed. Plant and role selection return to the login screen |
| TC-S00-12 | C | 6 | Click Reset demo data, then Cancel in the confirm dialog | Nothing is reset |
| TC-S00-13 | E | 7 | Viewport 375 × 812 | The bottom navigation is visible. The sidebar is not in the DOM or is hidden |
| TC-S00-14 | E | 7 | Viewport 1280 × 800 | The sidebar is visible. No bottom navigation |
| TC-S00-15 | U | 0.3 | Each registry (`routes`, `nav`, `seed`, `approval`, `widget`) | Exports `register*` and `list*` functions. Registering a duplicate id throws `DuplicateRegistrationError` |
| TC-S00-16 | U | tech | `api/client` wrapper with delay 0 | Returns a resolved Promise with the value. A thrown store error becomes a rejected Promise with `{ code, message }` |

---

## S-01 · Domain contracts, UI kit, stock ledger

### Formatters (`lib/format.ts`)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S01-01 | U | 2 | `formatINR(1234567)` | `"₹12,34,567.00"` |
| TC-S01-02 | U | 2 | `formatINR(0)`, `formatINR(999.5)`, `formatINR(-2500)` | `"₹0.00"`, `"₹999.50"`, `"-₹2,500.00"` |
| TC-S01-03 | U | 2 | `formatINR(10000000)` | `"₹1,00,00,000.00"` (crore grouping) |
| TC-S01-04 | U | 2 | `formatKg(12250)` | `"12,250 kg"` |
| TC-S01-05 | U | 2 | `formatMT(12250)` (input in kg) | `"12.25 MT"`. `formatMT(500)` gives `"0.50 MT"` |
| TC-S01-06 | U | 2 | `formatDate(new Date('2026-12-23'))` | `"23-Dec-2026"` |
| TC-S01-07 | U | 2 | `formatDate(null)` | `"—"` |

### Stock ledger (`lib/stock.ts`)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S01-08 | U | 3 | `postStockMovement` +1,000 kg Clear PET into the Bale Yard, then `getStock({ itemId, zoneId })` | 1,000 |
| TC-S01-09 | U | 3 | +1,000, then −400 in the same item and zone | 600, and 2 movements are recorded with their `refType` / `refId` |
| TC-S01-10 | U | 3 | −1 on an item with 0 stock | Throws `NegativeStockError`. Stock is unchanged and no movement is recorded |
| TC-S01-11 | U | 3 | Stock in 2 zones (Bale Yard 500, WIP 300). `getStock({ itemId })` | 800. Filtering by zone gives 500 and 300 |
| TC-S01-12 | U | 3 | Movements for 2 grades of the same item. Filter by grade | Each grade's own total |
| TC-S01-13 | U | 3 | A movement with `lotId`. `getStock({ lotId })` | That lot's balance |
| TC-S01-14 | U | 3 | A movement for an unknown `itemId` or `zoneId` | Throws `UnknownRefError` |
| TC-S01-15 | U | 3 | A movement with `qty: 0` | Throws `InvalidQtyError` |
| TC-S01-16 | U | 3 | Lint rule / architecture test: only `lib/stock.ts` writes to `store.stockMovements` | A static check (grep test or eslint `no-restricted-imports`) passes |

### Document numbers (`lib/docNumber.ts`)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S01-17 | U | 4 | `next('PLX', 'GRN', 2026-12-23)` on an empty store | `"PLX/GRN/26-27/0001"` |
| TC-S01-18 | U | 4 | Called twice | `…/0001`, then `…/0002` |
| TC-S01-19 | U | 4 | Date 31-Mar-2027 / 01-Apr-2027 | FY `26-27` / FY `27-28`. The sequence restarts at 0001 in the new FY |
| TC-S01-20 | U | 4 | `PLX/GRN` and `PLM/GRN`, and `PLX/PO` | Each has its own independent sequence |

### UI kit

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S01-21 | C | 5 | `DataTable` with 30 rows, page size 10 | Shows 10 rows and "1–10 of 30". Next shows rows 11–20 |
| TC-S01-22 | C | 5 | `DataTable`: click a column header | Rows sort ascending, then descending on a second click |
| TC-S01-23 | C | 5 | `DataTable`: type in the filter box | Only matching rows are shown |
| TC-S01-24 | C | 5 | `DataTable` CSV export | Downloads a CSV with a header row and the **filtered** rows (spy on the Blob or URL) |
| TC-S01-25 | C | 5 | `DataTable` with 0 rows | Renders `EmptyState` with the message prop |
| TC-S01-26 | C | 5 | `StatusChip status="APPROVED"` / `"REJECTED"` / an unknown status | Green / red / gray variant classes. An unknown status still renders its text |
| TC-S01-27 | C | 5 | `KpiTile value=82.7 target=85 unit="%"` with lower-is-worse | Shows "82.7%", "Target 85%" and the amber state |
| TC-S01-28 | C | 5 | `Stepper` with 8 steps, current = 3 | Steps 1–2 are marked done, 3 current, 4–8 upcoming. `aria-current="step"` is on step 3 |
| TC-S01-29 | C | 5 | `FormField` with a Zod schema `min(1)`, submitted empty | Shows the error text under the field. The field has `aria-invalid="true"` |
| TC-S01-30 | C | 5 | `ConfirmDialog`: confirm / cancel | `onConfirm` is called once / not called |
| TC-S01-31 | C | 5 | `MobileActionButton` | Rendered height ≥ 44px (computed style) and an accessible name |
| TC-S01-32 | E | 5 | Visit `/dev/kit` | Every kit component renders with no console errors |

### Base seed

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S01-33 | U | 6 | Plant A seed zones | Exactly: Bale Yard, WIP, FG Godown, Scrap Yard, Stores |
| TC-S01-34 | U | 6 | Plant A seed items | Include PET bales (Clear, Green, Brown, Mixed), flakes (Natural, Green, Brown), rPSF grades and the scrap items. Every item has a `category`, `uom`, `hsn` and `gstRate` |
| TC-S01-35 | U | 6 | Plant A seed machines | Every machine has a `stage` from the Plant A stage list, a `targetYield` between 0 and 100, and a unique `code` |
| TC-S01-36 | U | 1 | Type check (`tsc --noEmit`) on a fixture of every entity | Compiles. This guards the contracts |
