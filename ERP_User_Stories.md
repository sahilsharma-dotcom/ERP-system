# Pashupati ERP Prototype: User Stories (Vertical Slices)

**Source of truth for scope:** [ERP_Prototype_Scope.md](ERP_Prototype_Scope.md)
**Product Owner view:** each story is a **thin vertical slice**. One story covers the UI screen, the mock-API function, the store slice, the seed data and the business rules for **one user outcome**, so it can be demoed on its own once it is merged.
**Who picks these up:** independent coding agents, working in parallel.

---

## 0. How to Use This Backlog (read before picking a story)

### 0.1 Slicing rules we follow
1. **Every story ends in something clickable.** No story is "build the database" or "build components". The two enabler stories (S-00, S-01) are the only exceptions, and they exist to unblock parallel work.
2. **Each story owns its module folder** (`src/modules/<module>/<feature>/`). Agents should not edit another story's feature folder.
3. **Shared files are extended only through registries** (see 0.3), which avoids merge conflicts.
4. **Seed data travels with the story.** If a story needs scrap dealers, it adds `src/data/<plant>/<feature>.seed.ts` and registers that file.
5. **Business rules live in pure functions** in `src/lib/` or the feature's `logic.ts`, each with unit tests. Examples: yield %, net weight, GST split.

### 0.2 Agent pickup protocol
| Step | Action |
|---|---|
| 1 | Pick a story whose **Depends on** stories are all `Done` (see the dependency map in Section 13) |
| 2 | Mark it `In Progress — <agent-id>` in the status table in Section 14 |
| 3 | Branch: `story/S-XX-short-name` |
| 4 | Build it. Meet **every** acceptance criterion and the Definition of Done |
| 5 | Add a demo note to the PR: which role and plant to select, and the clicks that show the story working |
| 6 | Mark it `Done` |

If a story turns out larger than its estimate, **split it**: add `S-XXa` / `S-XXb` and note the split. Don't silently cut acceptance criteria.

### 0.3 Shared registries (created in S-00, extended by everyone)
| Registry | File | What stories add |
|---|---|---|
| Routes | `src/app/routes.registry.ts` | One entry per screen: `{ path, element, roles, plants }` |
| Navigation | `src/app/nav.registry.ts` | Sidebar items, grouped by module |
| Seed data | `src/data/seed.registry.ts` | `registerSeed(plant, key, data)` |
| Store slices | `src/store/index.ts` | One slice per feature, combined automatically |
| Approval types | `src/modules/approvals/approval.registry.ts` | `{ type, title, renderDetail, onApprove, onReject }` |
| Dashboard widgets | `src/modules/dashboard/widget.registry.ts` | `{ id, plants, roles, component, area }` |

### 0.4 Definition of Ready (PO checks this before a story enters the backlog)
- Has a user, a goal and a reason
- Acceptance criteria are testable
- Dependencies are listed
- Demo data is specified

### 0.5 Definition of Done (applies to every story)
- [ ] All acceptance criteria pass when clicked through in the browser
- [ ] Reads and writes go **only** through `src/api/*` (screens never touch the store directly)
- [ ] Data persists across a page reload (localStorage), and **Reset demo data** restores the seed state
- [ ] Respects the active **plant** and **role**: hidden or disabled when it shouldn't be visible
- [ ] Mobile-tagged stories work at **375px** width with touch targets of at least 44px
- [ ] Indian formats: ₹ 12,34,567.00, DD-MMM-YYYY, kg / MT
- [ ] Empty, loading and error states are handled
- [ ] Unit tests for the pure business-rule functions
- [ ] `npm run build` and `npm run lint` pass
- [ ] Demo note in the PR

### 0.6 Sizing
**S** = up to ½ day of agent work · **M** = about 1 day · **L** = about 2 days (consider splitting).
**Priority:** **P1** = needed for the demo script · **P2** = strengthens the demo · **P3** = nice to have.

---

## 1. Personas

| Code | Persona | Plant | Device |
|---|---|---|---|
| PH | Plant Head | A, B | Desktop |
| GS | Gate Security | A, B | Mobile |
| WB | Weighbridge Operator | A, B | Desktop / tablet |
| PO | Purchase Officer | A, B | Desktop |
| SS | Shift Supervisor | A, B | Mobile / tablet |
| QC | QC Inspector | A, B | Tablet |
| SK | Store / Warehouse Keeper | A, B | Desktop / tablet |
| SD | Sales / Dispatch | A, B | Desktop |

**Plant A** = Pashupati Polytex (recycling). **Plant B** = Pashupati Laminators (packaging).

---

## 2. Epic Map

| Epic | Name | Stories |
|---|---|---|
| E0 | Foundation (enablers) | S-00, S-01 |
| E1 | Scrap Procurement (post-facto PO) | S-10 → S-19 |
| E2 | Production: Shift Logging | S-20 → S-25 |
| E3 | Quality | S-30, S-31 |
| E4 | Warehouse & Inventory | S-40 → S-44 |
| E5 | Plant Head Dashboard | S-50 → S-55 |
| E6 | Packaging Plant (Plant B) | S-60 → S-64 |
| E7 | Sales: Quote to Invoice | S-70 → S-76 |
| E8 | Gate Passes | S-80 → S-83 |
| E9 | Approvals | S-90, S-91 |
| E10 | Reports | S-A0 → S-A3 |
| E11 | Demo Readiness | S-B0 → S-B3 |

---

## E0. Foundation (Enablers)

### S-00 · Walking skeleton: log into a plant, switch roles, see one live screen
**Size:** M · **Priority:** P1 · **Depends on:** none · **Blocks:** everything

> **As a** presenter,
> **I want to** open the app, choose Polytex or Laminators and switch between roles,
> **so that** I can show each user's view in a single demo session.

**Acceptance criteria**
1. **Given** the app loads, **when** I am not logged in, **then** I see a login screen with the client logo placeholder and two plant cards: *Pashupati Polytex — Recycling, Kashipur* and *Pashupati Laminators — Packaging, Kashipur*.
2. **When** I pick a plant, **then** I land on `/dashboard` inside the app shell: a sidebar, and a top bar showing the plant name, a role switcher, an approvals bell (count 0), and a "Reset demo data" item in the user menu.
3. The role switcher lists all 8 personas. Changing the role **filters the sidebar** to the routes allowed for that role (driven by `routes.registry`).
4. The top bar has a plant switcher. Switching plant reloads the data scope without a full page refresh.
5. A placeholder dashboard page reads a "hello" value through `src/api/` from the store, which is hydrated from seed data. This proves the whole path from screen to API to store to seed.
6. The chosen plant and role persist across reloads. "Reset demo data" clears localStorage and re-seeds.
7. Below 768px the app switches to `MobileShell`, with a bottom navigation bar and no sidebar.

**Technical notes:** Vite + React 18 + TS, Tailwind, shadcn/ui, React Router, Zustand with `persist`, Vitest, ESLint. Create all registries from 0.3 (empty), the `src/api/client.ts` pattern (async functions with an artificial 150–300ms delay), and the folder structure from scope doc §11.

---

### S-01 · Shared domain contracts, UI kit and the stock ledger service
**Size:** M · **Priority:** P1 · **Depends on:** S-00 · **Blocks:** most stories

> **As a** developer agent,
> **I want** one agreed set of entity types, formatters, core components and a single way to move stock,
> **so that** parallel stories fit together without rework.

**Acceptance criteria**
1. `src/types/` defines the core entities: `Plant, Role, Party (supplier|customer, gstRegistered, gstin, state), Item (category: RM|WIP|FG|SCRAP|CONSUMABLE, uom, hsn, gstRate), Grade, Zone, Machine (stage, targetYield), Lot, StockMovement, Document refs`.
2. `src/lib/format.ts` provides `formatINR`, `formatKg`, `formatMT` and `formatDate` (DD-MMM-YYYY), with tests.
3. `src/lib/stock.ts` provides `postStockMovement({ itemId, gradeId?, zoneId, qty (+/-), uom, refType, refId, lotId? })` and `getStock(filters)`. **This is the only way stock changes.** Negative stock is rejected with an error. Tests included.
4. `src/lib/docNumber.ts` generates numbers like `PLX/GRN/26-27/0001` (plant prefix PLX / PLM, financial year).
5. Components in `src/components/`, each shown on a hidden `/dev/kit` page: `DataTable` (TanStack: sort, filter, paginate, CSV export), `StatusChip` (colour by status), `KpiTile` (value, target, delta, colour), `Stepper`, `PageHeader`, `FormField` wrappers (RHF + Zod), `ConfirmDialog`, `EmptyState`, `MobileActionButton`.
6. Base seed for both plants: zones (scope §6.5), item and grade catalogue (scope §10) and machines (scope §10).

---

## E1. Scrap Procurement: Post-facto PO (Plant A)

> **Key business rule:** the scrap PO is created **after** the material arrives, because the dealer doesn't know the value in advance.
> Lifecycle: `AT_GATE → WEIGHED_GROSS → UNLOADED → WEIGHED_TARE → SORTED → DEDUCTED → RATE_PENDING_APPROVAL → APPROVED (PO+GRN) → BILLED → PAID`, plus `REJECTED` (rate rejected; it can be re-rated).

### S-10 · Gate security marks a scrap truck IN from a phone
**Size:** M · **Priority:** P1 · **Depends on:** S-01 · **Persona:** GS · **Mobile**

> **As** Gate Security,
> **I want to** log an arriving scrap truck in a few taps,
> **so that** the plant knows material has arrived and weighing can start.

**Acceptance criteria**
1. The gate home screen (mobile) shows a large **"+ Truck IN"** button and today's list of vehicles inside the plant.
2. The form has these fields: vehicle no. (validated against the Indian format, for example `UK06AB1234`, auto-uppercased), driver name, driver mobile (10 digits), dealer (searchable dropdown with an **"Add new dealer"** quick-add of name, mobile, town and a registered/unregistered toggle), material type (PET bales / Mixed plastic / Other), approximate quantity (optional), and a photo (mock upload with a placeholder thumbnail).
3. **On save:** an **Inward Gate Pass** (`PLX/GPI/...`) and a **Scrap Receipt** with status `AT_GATE` are created, linked to each other, with an in-time timestamp.
4. The vehicle appears in "Inside plant" with an elapsed-time counter.
5. The same vehicle number cannot be marked IN twice while it is still inside the plant (validation error).
6. Only the GS and PH roles can see this screen.

**Demo data:** 3 trucks already inside at seed time, at different stages.

---

### S-11 · Weighbridge records gross and tare to get net weight
**Size:** S · **Priority:** P1 · **Depends on:** S-10 · **Persona:** WB

> **As** the Weighbridge Operator,
> **I want to** record the loaded and empty truck weights,
> **so that** the net scrap weight is captured accurately and can't be disputed.

**Acceptance criteria**
1. The weighbridge screen lists trucks waiting for **Gross** (status `AT_GATE`) and trucks waiting for **Tare** (status `UNLOADED`).
2. Recording the gross weight (kg, integer, 1,000–60,000) sets status `WEIGHED_GROSS`, with the weigh slip no. and timestamp.
3. A **"Mark Unloaded"** action (WB or SK) moves the truck to `UNLOADED`.
4. Recording the tare weight sets status `WEIGHED_TARE` and calculates **Net = Gross − Tare** (`lib/weighment.ts`, tested). If tare ≥ gross, the entry is blocked.
5. A printable weigh slip preview (mock) shows vehicle, dealer, gross, tare, net and timestamps.
6. A **"Capture from weighbridge"** button fills in a realistic random weight (simulates the hardware) as well as allowing manual entry.

---

### S-12 · Purchase officer sorts the net weight into grades
**Size:** M · **Priority:** P1 · **Depends on:** S-11 · **Persona:** PO

> **As** the Purchase Officer,
> **I want to** split the net weight into PET grades after sorting,
> **so that** each grade can be priced separately.

**Acceptance criteria**
1. The scrap receipt detail page shows a **Stepper**: Gate → Weighment → Sorting → Deductions → Rate → Approval → GRN → Bill.
2. The sorting step has one row per grade (**Clear, Green, Brown, Mixed, Rejects**) with a kg field for each.
3. A live counter shows **Sorted total vs Net weight**. Up to ±0.5% difference is allowed as handling loss. More than that blocks saving, with a message.
4. Saving sets status `SORTED`.
5. Sorting can be edited until rate approval. After approval it is read-only.

---

### S-13 · Apply deductions to get the accepted weight per grade
**Size:** S · **Priority:** P1 · **Depends on:** S-12 · **Persona:** PO

> **As** the Purchase Officer,
> **I want to** deduct moisture, labels/caps and dirt,
> **so that** we pay only for usable material.

**Acceptance criteria**
1. For each grade, deductions can be entered as **%** (moisture, labels/caps, dirt) and/or **fixed kg**.
2. An "Apply to all grades" shortcut fills one % across every grade.
3. **Accepted kg = sorted kg × (1 − Σ%) − fixed kg**, floored at 0 (`logic.ts`, tested).
4. **Rejects** default to 100% deduction (₹0 value), with an option to override.
5. A summary shows total deducted kg and total accepted kg. Saving sets status `DEDUCTED`.

---

### S-14 · Fix rates with a reference to past prices and send for approval
**Size:** M · **Priority:** P1 · **Depends on:** S-13 · **Persona:** PO

> **As** the Purchase Officer,
> **I want to** enter a ₹/kg rate per grade while seeing recent rates,
> **so that** I can negotiate fairly and the plant head can trust the price.

**Acceptance criteria**
1. Each grade row shows the accepted kg, a rate field (₹/kg, 2 decimals), and the line amount.
2. Beside each rate field: **this dealer's last 5 rates** for that grade (date + rate), and **today's average rate** across all dealers.
3. A rate more than **5% above today's average** is highlighted amber and needs a remark. The threshold is a plant setting.
4. A total value is shown with an indicative GST line (placeholder rate from the item master).
5. **"Submit for approval"** sets status `RATE_PENDING_APPROVAL` and registers an approval item of type `SCRAP_RATE`.
6. The seed has 60 days of past receipts, so the reference rates look realistic.

---

### S-15 · Plant head approves the scrap rate, and the PO and GRN are created automatically
**Size:** L · **Priority:** P1 · **Depends on:** S-14, S-90 · **Persona:** PH

> **As** the Plant Head,
> **I want to** approve, modify or reject the proposed scrap rates from my approvals inbox,
> **so that** no material is valued without my sign-off, and the paperwork is generated for me.

**Acceptance criteria**
1. The approval card shows the dealer, vehicle, grades, accepted kg, proposed rate, last-5 average, deviation % (amber/red) and total value.
2. **Approve:** in one action the system creates a **post-facto Purchase Order** (`PLX/PO/...`, flagged `postFacto: true`) and a **GRN** (`PLX/GRN/...`). It then posts stock movements into the **Bale Yard** zone, one per grade, for the accepted kg, and sets status `APPROVED`.
3. **Modify:** the plant head edits the rates inline, then approves. The original and the final rates are both stored and shown in the approval history.
4. **Reject:** a reason is required. Status goes to `REJECTED` and the PO can re-rate and resubmit (a new approval item is created).
5. The approved receipt shows links to its PO and GRN. Each document opens a read-only print-style view.
6. The approvals bell count goes down. The Bale Yard stock increases (visible in S-40 when that story is done).

---

### S-16 · Record the purchase bill, or generate a self-invoice for an unregistered dealer
**Size:** M · **Priority:** P1 · **Depends on:** S-15 · **Persona:** PO

> **As** the Purchase Officer,
> **I want to** record the dealer's bill, or generate a purchase voucher when the dealer has no GST registration,
> **so that** accounts has a valid document for every truck.

**Acceptance criteria**
1. On an `APPROVED` receipt there is a **"Create Bill"** action.
2. **Registered dealer:** enter the dealer invoice no. and date. The amount is pre-filled from the GRN, and any difference is flagged. The GST split is CGST+SGST if the dealer's state is Uttarakhand, otherwise IGST (`lib/gst.ts`, tested).
3. **Unregistered dealer:** the system generates a **self-invoice / purchase voucher** (`PLX/SIV/...`) with an **"RCM applicable"** badge and a note *"Treatment to be confirmed by CA"*.
4. Saving sets status `BILLED`. The bill shows in the receipt and in the purchase register (S-A1).
5. A print preview carries the plant letterhead.

---

### S-17 · Track and mark scrap dealer payments
**Size:** S · **Priority:** P2 · **Depends on:** S-16 · **Persona:** PO, PH

> **As** the Purchase Officer,
> **I want to** see which dealers are due payment today and mark payments,
> **so that** small dealers keep supplying us.

**Acceptance criteria**
1. Each bill has a payment status: **Pending / Part-paid / Paid**, plus a due date (default: bill date + plant setting of 0–2 days).
2. "Record payment" captures the amount, mode (Cash/UPI/NEFT/Cheque), reference and date. Part payment is supported.
3. A "Dues" tab on the receipts list shows **Due today** (red) and **Overdue** (dark red) badges.
4. When fully paid, the receipt status becomes `PAID`.

---

### S-18 · Scrap receipts list with live status
**Size:** S · **Priority:** P1 · **Depends on:** S-10 · **Persona:** PO, PH

> **As** the Purchase Officer,
> **I want** one list of all scrap trucks and where each one is stuck,
> **so that** I can chase the bottlenecks.

**Acceptance criteria**
1. A DataTable with columns: receipt no., date, vehicle, dealer, net kg, accepted kg, value, **status chip**, and age (hours since gate in).
2. Quick-filter chips for each status, with counts. Plus date range, dealer and free-text search.
3. Clicking a row opens the receipt detail (stepper) at the current step.
4. Rows stuck in one status for more than 4 hours show an amber clock icon.
5. CSV export.

> Note: this story can start as soon as S-10 is done. Columns for later steps show "—" until those stories land.

---

### S-19 · Manage scrap dealers and see their rate history
**Size:** M · **Priority:** P2 · **Depends on:** S-01 · **Persona:** PO

> **As** the Purchase Officer,
> **I want** a dealer master showing GST status and past trade,
> **so that** I know who I'm dealing with before fixing a rate.

**Acceptance criteria**
1. A dealer list with name, town, mobile, **Registered / Unregistered** badge, GSTIN, total trucks (last 90 days) and total kg.
2. The create/edit form validates GSTIN (15-character format) only when the dealer is marked registered. The state code is derived from the GSTIN.
3. The dealer detail page has tabs for Profile, Receipts, **Rate history chart** (₹/kg by grade over time, Recharts) and Dues.
4. Seed: 15 dealers across Kashipur, Rudrapur, Moradabad, Bareilly and Haldwani, about 60% of them unregistered.
5. The quick-add from S-10 creates records in this same master (shared API).

---

## E2. Production: Shift Logging

### S-20 · View lines and machines with their target yields
**Size:** S · **Priority:** P1 · **Depends on:** S-01 · **Persona:** PH

> **As** the Plant Head,
> **I want to** see every line and machine with its stage and target yield,
> **so that** performance is always measured against the right benchmark.

**Acceptance criteria**
1. A machine master grouped by **stage**, with stages in process order (Plant A: Bale Opening → Sorting → Grinding → Hot Wash → Drying → Fibre Spinning / Extrusion).
2. Columns: code, name, stage, capacity (kg/hr), **target yield %**, status (Running / Idle / Breakdown).
3. Only the PH can edit the target yield and status.
4. Seed targets are realistic. Wash lines are about 85%. Spinning is about 96%.

---

### S-21 · Supervisor logs a shift's production on a tablet and sees yield instantly
**Size:** L · **Priority:** P1 · **Depends on:** S-20, S-01 · **Persona:** SS · **Mobile/tablet**

> **As** a Shift Supervisor,
> **I want to** enter what went into and came out of my machine this shift,
> **so that** production and yield are recorded without paper registers.

**Acceptance criteria**
1. The form has: date (default today), shift (**A / B / C**, defaulting to the current shift by clock: A 06–14, B 14–22, C 22–06), and machine (filtered to the supervisor's plant).
2. The **input** item, grade and kg options come from the machine's stage config (for example, Hot Wash takes Clear PET bales). The available stock in the source zone is shown.
3. The **output** item, grade and kg options also come from the stage config (for example, Hot Wash produces Natural flakes).
4. **Waste lines**, each with a kg value and type: *Sellable scrap* (to the Scrap Yard), *Reusable* (back to WIP), *Disposal* (no stock).
5. **Yield % = output ÷ input** is calculated live and coloured against the machine target: green ≥ target, amber within 3 points, red below that. **Unaccounted loss** = input − output − waste is shown. If it exceeds 2% it needs a remark.
6. **On submit:** stock movements post through `postStockMovement`: input out of the source zone, output into WIP as a **new Lot** (`PLX/LOT/...`, QC status **Pending**), sellable scrap into the Scrap Yard, reusable waste into WIP. If input exceeds the available stock, the entry is blocked.
7. A machine and shift combination can't be logged twice for the same date. Editing is allowed until QC acts on the lot.
8. Big touch inputs, a numeric keypad on mobile, and a single scroll with a sticky submit button.

---

### S-22 · Record downtime with reasons in the shift log
**Size:** S · **Priority:** P2 · **Depends on:** S-21 · **Persona:** SS

> **As** a Shift Supervisor,
> **I want to** log how long the machine was stopped and why,
> **so that** recurring problems become visible.

**Acceptance criteria**
1. The shift log has a "Downtime" section with repeatable rows: minutes, reason (seeded list: Screen choke, Power cut, Raw material shortage, Mechanical breakdown, Changeover, Planned maintenance, Other) and remark.
2. Total downtime cannot exceed 480 minutes per shift.
3. Downtime is stored with the shift log and is available to S-53 and S-A3.

---

### S-23 · Browse and filter shift logs
**Size:** S · **Priority:** P2 · **Depends on:** S-21 · **Persona:** PH, SS

> **As** the Plant Head,
> **I want to** look through shift logs by date, shift and line,
> **so that** I can investigate poor yields.

**Acceptance criteria**
1. A DataTable with date, shift, machine, input kg, output kg, waste kg, **yield % (coloured)**, downtime minutes, supervisor and lot no.
2. Filters for date range, shift, stage, machine and "below target only".
3. A row opens a read-only detail view with linked stock movements and the lot.
4. Seed: 30 days × 3 shifts × all machines for Plant A, with realistic noise, and Wash Line 2 consistently about 4 points under target (a story for the demo).

---

### S-24 · See every lot and where it is
**Size:** S · **Priority:** P2 · **Depends on:** S-21 · **Persona:** PH, QC, SK

> **As** the Store Keeper,
> **I want** a list of production lots with their QC status and current zone,
> **so that** I know what can move forward or be sold.

**Acceptance criteria**
1. A lot list with lot no., item, grade, kg, produced date and shift, machine, **QC status chip**, current zone, and remaining kg.
2. Lot detail shows its origin (the shift log), QC history and movements.

---

### S-25 · View a live line status board
**Size:** M · **Priority:** P3 · **Depends on:** S-20, S-21 · **Persona:** PH

> **As** the Plant Head,
> **I want** a visual board of every machine's state this shift,
> **so that** I can see problems on the floor at a glance.

**Acceptance criteria**
1. A tile grid grouped by stage. Each tile shows machine, status colour, current shift yield and output kg.
2. Clicking a tile opens its latest shift log.
3. It refreshes when new shift logs are posted, without a page reload (store subscription).

---

## E3. Quality

### S-30 · QC inspector passes, fails or holds production lots
**Size:** M · **Priority:** P1 · **Depends on:** S-21 · **Persona:** QC · **Tablet**

> **As** the QC Inspector,
> **I want to** mark each new lot Pass, Fail or Hold,
> **so that** only good material moves forward or reaches customers.

**Acceptance criteria**
1. A "QC Pending" queue lists lots with status Pending, oldest first, with a count badge in the nav.
2. Action buttons: **Pass / Fail / Hold**, with remarks (required for Fail and Hold), inspector name and timestamp.
3. **Pass:** the lot becomes available. If it is a finished good (for example fibre), it moves from WIP to the **FG Godown** with a zone movement.
4. **Hold:** the lot stays where it is and is **blocked** from issue and dispatch (enforced in `stock.ts` via a `blocked` flag on lots).
5. **Fail:** choose **Rework** (back to WIP, flagged) or **Scrap** (moves to the Scrap Yard).
6. A held lot can later be changed to Pass or Fail. The history keeps every decision.

---

### S-31 · QC check on purchased raw material (non-scrap)
**Size:** S · **Priority:** P2 · **Depends on:** S-62 · **Persona:** QC

> **As** the QC Inspector,
> **I want to** pass or fail incoming granules, filler and masterbatch against their GRN,
> **so that** bad raw material doesn't enter production.

**Acceptance criteria**
1. A GRN with QC Pending appears in the same QC queue, under a "Raw material" tab.
2. **Pass** releases the stock in the RM Store. **Fail** moves it to a "Rejected — Return to supplier" state (no further flow in the prototype).

---

## E4. Warehouse & Inventory

### S-40 · Store keeper sees stock by zone
**Size:** M · **Priority:** P1 · **Depends on:** S-01 · **Persona:** SK, PH

> **As** the Store Keeper,
> **I want to** see how much of each item and grade sits in each zone,
> **so that** I always know what we have and where.

**Acceptance criteria**
1. **Zone cards** at the top (Bale Yard, WIP, FG Godown, Scrap Yard, Stores) show the total MT and number of items in each.
2. Clicking a zone opens a DataTable: item, grade, qty in the base UOM, qty in an alternative UOM (for example bales or bags, using conversion factors from the item master), lots count, and last movement date.
3. Held lots are shown with a lock icon and excluded from "Available".
4. A toggle switches between "Group by item" and "Group by lot".
5. Numbers come only from `getStock()`, so they reflect every movement posted by other stories.

---

### S-41 · View an item's stock ledger
**Size:** S · **Priority:** P2 · **Depends on:** S-40 · **Persona:** SK, PH

> **As** the Store Keeper,
> **I want to** see every movement of an item, with the document that caused it,
> **so that** I can explain any stock figure.

**Acceptance criteria**
1. Columns: date, document type and no. (clickable), zone, in, out and a running balance.
2. Filters for zone, date range and grade.
3. Opening balance at the start of the date range, and closing balance at the end.

---

### S-42 · Transfer stock between zones
**Size:** S · **Priority:** P2 · **Depends on:** S-40 · **Persona:** SK

> **As** the Store Keeper,
> **I want to** move material between zones (for example reusable waste back to WIP, or flakes to the FG Godown for sale),
> **so that** the system matches the floor.

**Acceptance criteria**
1. The form has item, grade, lot (optional), from zone, to zone, qty and remark. The available qty is shown.
2. Posts two movements, out and in, under one transfer document `PLX/ZT/...`.
3. Blocked if from = to, if qty exceeds the available stock, or if the lot is held.

---

### S-43 · Get low-stock alerts
**Size:** S · **Priority:** P2 · **Depends on:** S-40 · **Persona:** SK, PH, PO

> **As** the Purchase Officer,
> **I want to** be warned when key materials are running out,
> **so that** I can line up dealers before the line stops.

**Acceptance criteria**
1. The item master has a **minimum stock** field and an **average daily consumption** field (derived from the last 7 days of shift logs where available, otherwise seeded).
2. An alerts list shows the item, current stock, **days of cover** (stock ÷ daily consumption) and the minimum. Red below 2 days, amber below 5.
3. It exposes `api.inventory.lowStock()` for the dashboard widget (S-54).
4. Seed: Clear PET bales are at about 1.8 days of cover, for the demo.

---

### S-44 · Issue material from the store to production
**Size:** S · **Priority:** P3 · **Depends on:** S-40 · **Persona:** SK

> **As** the Store Keeper,
> **I want to** issue consumables and spares to a machine,
> **so that** consumption is tracked against a line.

**Acceptance criteria**
1. The form has item (CONSUMABLE category), qty, machine, requested by and remark.
2. Posts an out movement from Stores with a `PLX/MI/...` document.

---

## E5. Plant Head Dashboard

> All widgets register through `widget.registry` and read their data through `api.dashboard.*`. **Both plants** use the same widgets, driven by plant stage config.

### S-50 · See today's yield and loss KPIs at a glance
**Size:** M · **Priority:** P1 · **Depends on:** S-21 · **Persona:** PH

> **As** the Plant Head,
> **I want** the headline production numbers on top of my home screen,
> **so that** I know within 5 seconds whether today is a good day.

**Acceptance criteria**
1. Five KpiTiles: **Input processed (MT)**, **Output (MT)**, **Overall yield %** (vs target), **Process loss %** (vs target) and **Scrap generated (MT)**.
2. A period toggle: **Current shift / Today / Month-to-date**.
3. Each tile shows the change vs the previous period, coloured.
4. Values recalculate as soon as a new shift log is posted.

---

### S-51 · See where material is lost along the production chain
**Size:** M · **Priority:** P1 · **Depends on:** S-50 · **Persona:** PH

> **As** the Plant Head,
> **I want to** see material flowing stage by stage with the loss at each step,
> **so that** I know which stage is eating my margin.

**Acceptance criteria**
1. A horizontal funnel or Sankey-style bar chart: for example **Bales 100 MT → Sorted 96 → Ground 95 → Washed 84 → Dried 83 → Fibre 80**.
2. Each stage shows its output MT, stage yield % and the loss MT. The worst stage (vs target) is highlighted.
3. Uses the same period toggle as S-50.
4. Clicking a stage opens shift logs (S-23) filtered to that stage.

---

### S-52 · Track the yield trend over 30 days
**Size:** S · **Priority:** P2 · **Depends on:** S-50 · **Persona:** PH

> **As** the Plant Head,
> **I want** a 30-day yield trend per line against target,
> **so that** I can tell a one-off from a pattern.

**Acceptance criteria**
1. A line chart with one series per line in the chosen stage (stage dropdown) and a dashed target line.
2. A legend toggles series. A tooltip shows the date and yield.

---

### S-53 · Compare lines in the current shift
**Size:** S · **Priority:** P1 · **Depends on:** S-50, S-22 · **Persona:** PH

> **As** the Plant Head,
> **I want** a table of every machine's performance this shift,
> **so that** I can call the right supervisor.

**Acceptance criteria**
1. Columns: machine, stage, input, output, yield % (coloured), target, gap, downtime minutes and supervisor.
2. Sorted by gap to target, worst first.
3. Machines not logged yet this shift show "Not logged".

---

### S-54 · See what needs attention in side panels
**Size:** M · **Priority:** P1 · **Depends on:** S-90, S-43, S-80 · **Persona:** PH

> **As** the Plant Head,
> **I want** my pending actions and alerts beside the numbers,
> **so that** I can act from the home screen.

**Acceptance criteria**
1. **Pending approvals:** the count and the top 5, each opening the approval detail.
2. **Trucks at the gate / inside:** count, plus the oldest-waiting vehicle.
3. **Low stock:** the top 3 items with days of cover.
4. **Dispatches due today:** count, opening the dispatch plan (shows "Coming soon" if S-74 isn't done yet).
5. Each panel renders independently. A missing data source shows an empty state, not an error.

---

### S-55 · Downtime reasons this week
**Size:** S · **Priority:** P3 · **Depends on:** S-22 · **Persona:** PH

> **As** the Plant Head,
> **I want to** see the top downtime reasons this week,
> **so that** I can fix root causes.

**Acceptance criteria**
1. A horizontal bar chart of total minutes by reason over the last 7 days, filterable by stage.

---

## E6. Packaging Plant (Plant B: Laminators)

### S-60 · Switch to Laminators and see packaging data
**Size:** M · **Priority:** P1 · **Depends on:** S-01, S-20 · **Persona:** All

> **As** the presenter,
> **I want** Laminators to have its own items, zones, machines and stages,
> **so that** the packaging plant feels real, not a copy of the recycling plant.

**Acceptance criteria**
1. Plant B stage config: **Mixing → Tape Extrusion → Circular Looms → Lamination/Coating → Printing → Cutting & Stitching → Baling**, each with its input and output items.
2. Seed: items (PP raffia granules PPRF02LA, HDPE granules, calcium filler, masterbatch Yellow/Red/Blue, ink, thread, BOPP film; tape; fabric rolls by width × GSM × colour; cement, fertilizer, sugar and BOPP bags; FIBC; scrap types), machines (Tape Line 1–4, Looms 1–40, Lamination 1, Printing 1–2, Stitching 1–6) and zones (RM Store, WIP, FG Godown, Scrap Yard, Stores).
3. UOM conversions: fabric in metres ↔ kg (via GSM × width), bags ↔ bales (500 or 1,000 per bale, set per item).
4. Switching to Laminators changes the dashboard, the shift log options (S-21 works without code changes) and stock, using document prefix `PLM/`.
5. 30 days of shift-log seed for Plant B.

---

### S-61 · Raise a purchase request and PO for granules and consumables
**Size:** M · **Priority:** P2 · **Depends on:** S-60 · **Persona:** PO

> **As** the Purchase Officer at Laminators,
> **I want to** raise a PO before material arrives,
> **so that** regular suppliers deliver against an agreed price and quantity.

**Acceptance criteria**
1. A purchase request (item, qty, required-by date, requested by) is converted into a PO (supplier, rate, GST, delivery date, terms).
2. PO list with statuses: **Open / Partly received / Closed**.
3. Print preview of the PO.
4. This is the **normal (pre-facto) PO**. It must look clearly different from the post-facto scrap PO (no `postFacto` badge).

---

### S-62 · Receive goods against a PO at the gate
**Size:** M · **Priority:** P2 · **Depends on:** S-61, S-10 · **Persona:** GS, SK

> **As** the Store Keeper,
> **I want to** receive a delivery against its PO,
> **so that** stock and the PO balance update together.

**Acceptance criteria**
1. The gate IN form (from S-10) gets a **"Against PO"** mode: pick an open PO and the truck is linked to it.
2. GRN: received qty per line (it may be less than the PO qty, and over-receipt beyond 5% is blocked). It posts stock into the **RM Store** with QC Pending.
3. The PO status updates to Partly received or Closed.

---

### S-63 · Track a production order for printed bags against a sales order
**Size:** L · **Priority:** P1 · **Depends on:** S-72, S-60 · **Persona:** PH, SS

> **As** the Plant Head at Laminators,
> **I want** each confirmed order for printed bags to become a production order with stage-by-stage progress,
> **so that** I can promise delivery dates and see where an order is stuck.

**Acceptance criteria**
1. When a sales order line for a **made-to-order bag item** is confirmed, a production order (`PLM/PRO/...`) is created, linked to the SO.
2. The production order shows the bag spec: size (for example 600×740 mm), GSM, colour, lamination Y/N, print colours, artwork reference (an image placeholder) and qty in bags and bales.
3. **Material check:** required fabric (calculated from bag size × qty × GSM) vs plain fabric stock. Any shortfall is shown in red with a "Plan on looms" note.
4. **Stage progress bar:** Fabric → Lamination → Printing → Stitching → Baled. Each stage shows done qty / required qty.
5. The shift log (S-21) gets an optional **"Against production order"** field for Printing and Stitching. Logged output advances the progress bar.
6. When the baled qty reaches the order qty, the production order becomes **Completed** and the SO line shows **Ready**.

---

### S-64 · Plain fabric and standard bags made to stock
**Size:** S · **Priority:** P3 · **Depends on:** S-60, S-21 · **Persona:** SS

> **As** a Shift Supervisor,
> **I want to** log plain fabric and standard bags without a production order,
> **so that** made-to-stock production stays simple.

**Acceptance criteria**
1. A shift log without the "Against production order" field posts output to WIP/FG as stock, the same as Plant A.
2. The FG Godown shows MTO stock (reserved for an SO, with a badge) separately from free stock.

---

## E7. Sales: Quote to Invoice

### S-70 · Manage customers and the price list
**Size:** M · **Priority:** P1 · **Depends on:** S-01 · **Persona:** SD

> **As** Sales,
> **I want** customer records with GST details and a price list per item,
> **so that** quotes and invoices fill in correctly.

**Acceptance criteria**
1. Customer master: name, GSTIN (validated), billing and shipping address, state (derived), contact and payment terms.
2. Price list per plant: item, grade, UOM, list rate (₹) and effective-from date.
3. Seed: about 10 **generic** customers per plant (for example "Shree Cement Works", "Kisan Fertilisers Ltd", "Ganga Spinning Mills"), with **no real brand names**, spread across UP, Uttarakhand, Rajasthan, Gujarat and Maharashtra (so both CGST/SGST and IGST cases appear).

---

### S-71 · Create a quote and preview it as a PDF
**Size:** M · **Priority:** P2 · **Depends on:** S-70 · **Persona:** SD

> **As** Sales,
> **I want to** send a professional quotation quickly,
> **so that** customers get a price the same day.

**Acceptance criteria**
1. The quote has customer, validity date, and lines (item, grade, qty, UOM, rate pre-filled from the price list and editable, discount %, amount), with GST shown by place of supply.
2. Statuses: **Draft / Sent / Accepted / Expired**.
3. A print preview on letterhead with terms.
4. For made-to-order bag items, a bag spec sub-form is captured on the line (feeds S-63).

---

### S-72 · Convert a quote to a sales order, with discount approval
**Size:** M · **Priority:** P1 · **Depends on:** S-70, S-90 · **Persona:** SD, PH

> **As** Sales,
> **I want to** turn an accepted quote (or a direct enquiry) into a sales order,
> **so that** production and dispatch can start, with any deep discounts signed off.

**Acceptance criteria**
1. "Convert to SO" copies the quote lines. A direct SO without a quote is also possible.
2. If any line's rate is more than **X% below list** (plant setting, default 3%), the SO is saved as **Pending Approval** and an approval item of type `SALES_DISCOUNT` is created (list vs offered price, discount %).
3. On approval, the SO becomes **Confirmed**. On rejection, it goes back to Draft with the reason.
4. A confirmed SO with made-to-order lines triggers a production order (S-63, when available).

---

### S-73 · Track sales order status
**Size:** S · **Priority:** P2 · **Depends on:** S-72 · **Persona:** SD, PH

> **As** Sales,
> **I want to** see each order's progress,
> **so that** I can answer "where is my order?" on the phone.

**Acceptance criteria**
1. An SO list with status chips: **Pending Approval → Confirmed → In Production → Ready → Partly Dispatched → Dispatched → Invoiced**.
2. SO detail has a horizontal timeline and per-line ordered, produced, dispatched and pending quantities.
3. Status changes automatically as linked documents (production order, dispatch, invoice) are created.

---

### S-74 · Plan a dispatch and create an outward gate pass
**Size:** L · **Priority:** P1 · **Depends on:** S-72, S-40, S-30 · **Persona:** SD, GS, WB

> **As** Dispatch,
> **I want to** pick finished goods for an order, load the truck and send it out with the right paperwork,
> **so that** what leaves the gate matches the order exactly.

**Acceptance criteria**
1. A dispatch plan lists confirmed or ready SOs with pending qty, due date and "Due today" highlights.
2. **Create dispatch:** select the SO lines and qty, then pick lots from the **FG Godown**. Only **QC-passed, non-held** lots are selectable. FIFO is suggested.
3. Vehicle details: vehicle no., driver, transporter, LR no. Tare and gross weighment reuses the S-11 components. If the net weight differs from the picked weight by more than 1%, a warning is shown.
4. Saving creates a **Dispatch Note** and an **Outward Gate Pass** (`/GPO/`) and posts stock out of the FG Godown.
5. The SO qty updates, and the status becomes Partly Dispatched or Dispatched.

---

### S-75 · Generate a GST tax invoice for a dispatch
**Size:** M · **Priority:** P1 · **Depends on:** S-74 · **Persona:** SD

> **As** Sales,
> **I want** a compliant-looking GST invoice generated from the dispatch,
> **so that** the truck leaves with the invoice and accounts doesn't re-type anything.

**Acceptance criteria**
1. "Create invoice" on a dispatch pre-fills everything: supplier GSTIN and state (Uttarakhand), customer GSTIN and place of supply, HSN, qty, rate, taxable value, and **CGST+SGST (intra-state) or IGST (inter-state)** (`lib/gst.ts`), plus round-off and the amount in words (Indian system).
2. **Mocked** fields: e-way bill no. (12 digits), IRN and a QR code placeholder, with the label "Demo — not filed".
3. An A4 print preview with the client logo, a bank details placeholder and a signature block.
4. The invoice is linked to the dispatch, outward gate pass and SO. The SO status becomes Invoiced when fully billed.
5. An invoice list with filters and the totals of the filtered set.

---

### S-76 · Sell scrap from the Scrap Yard
**Size:** M · **Priority:** P2 · **Depends on:** S-40, S-90, S-70 · **Persona:** SK, SD, PH

> **As** the Store Keeper,
> **I want to** sell accumulated scrap (labels, caps, cutting waste) to scrap buyers by weight,
> **so that** waste becomes revenue and leaves the plant with proper approval.

**Acceptance criteria**
1. A "Sell scrap" action on the Scrap Yard opens a form: scrap buyer (a customer of type scrap buyer), items, kg (from weighment) and ₹/kg.
2. Creates a **Scrap Invoice** (`/SINV/`) and a **Scrap / Non-returnable Gate Pass** in status **Pending Approval** (approval type `GATE_PASS`).
3. Only after PH approval can gate security mark the truck OUT. Then stock leaves the Scrap Yard.
4. Scrap sales revenue month-to-date is exposed for the dashboard (shown as a small tile if one is registered).

---

## E8. Gate Passes

### S-80 · Gate dashboard: expected, inside and exited vehicles
**Size:** M · **Priority:** P1 · **Depends on:** S-10 · **Persona:** GS, PH · **Mobile**

> **As** Gate Security,
> **I want** one screen showing every vehicle expected, inside and gone today,
> **so that** nothing moves through the gate unrecorded.

**Acceptance criteria**
1. Three tabs: **Expected** (open POs due today plus dispatches planned today), **Inside** (with elapsed time) and **Exited today**.
2. Search by vehicle no. (partial match, for example "1234").
3. Each vehicle card shows the linked documents and the gate pass type badge (Inward / Outward / Returnable / Scrap).
4. Exposes `api.gate.summary()` for S-54.

---

### S-81 · Mark a vehicle OUT, with a document check
**Size:** S · **Priority:** P1 · **Depends on:** S-80 · **Persona:** GS · **Mobile**

> **As** Gate Security,
> **I want to** let a vehicle out only when its paperwork is complete,
> **so that** no material leaves without authorisation.

**Acceptance criteria**
1. "Mark OUT" on an inside vehicle shows a checklist depending on the pass type:
   - Inward scrap: tare weighed ✔
   - Outward: invoice ✔, e-way bill no. ✔, seal no. entered
   - Scrap or returnable: **approval ✔** (the button is disabled with "Awaiting approval" until approved)
2. Records the out-time and closes the gate pass.

---

### S-82 · Send items out on a returnable gate pass and track their return
**Size:** M · **Priority:** P2 · **Depends on:** S-80, S-90 · **Persona:** SK, PH, GS

> **As** the Store Keeper,
> **I want to** send dies, rollers or parts out for repair on a returnable pass,
> **so that** we know what is outside and chase it when it's late.

**Acceptance criteria**
1. The form has party, items (free text plus qty and an identification mark), purpose and **expected return date**. It creates a pass in Pending Approval (approval type `GATE_PASS`).
2. After approval, the gate marks it OUT (S-81).
3. "Mark returned" (fully or partly, per item) is available at the gate. When all items are back, the pass is closed.
4. **Overdue** passes (past the expected return date and not returned) are shown in red, with a count on the gate dashboard and in the PH side panel.

---

### S-83 · Gate pass register
**Size:** S · **Priority:** P2 · **Depends on:** S-80 · **Persona:** PH, SK

> **As** the Plant Head,
> **I want** a single register of all gate passes,
> **so that** I can audit movements through the gate.

**Acceptance criteria**
1. Columns: pass no., type, date, vehicle, party, linked document, in/out time, status, approved by.
2. Filters for type, status, date and "overdue returnable".

---

## E9. Approvals

### S-90 · Plant head approvals inbox (framework plus the first type)
**Size:** M · **Priority:** P1 · **Depends on:** S-01 · **Persona:** PH

> **As** the Plant Head,
> **I want** every pending approval in one inbox with a live badge,
> **so that** I never hold up the plant.

**Acceptance criteria**
1. The inbox has tabs by type: **Scrap Rate / Sales Discount / Gate Pass**, each with a count. The bell badge in the top bar equals the total pending.
2. The list shows title, raised by, raised at, key value (₹ or qty) and age. It is sorted oldest first.
3. The detail panel is rendered by the type's registered `renderDetail`. Approve and Reject buttons call the type's `onApprove` / `onReject`. Rejecting needs a reason.
4. Ships the **registry** plus a dummy `DEMO` type for testing. Real types are registered by S-15, S-72, S-76 and S-82.
5. Only the PH can act. Other roles see items read-only, and only the ones they raised.

---

### S-91 · Approval history
**Size:** S · **Priority:** P2 · **Depends on:** S-90 · **Persona:** PH

> **As** the Plant Head,
> **I want** a record of what I approved, changed or rejected,
> **so that** decisions can be audited later.

**Acceptance criteria**
1. A history list with type, document, decision, original vs final value (for modified approvals), reason, decided by and decided at.
2. Filters for type, decision and date.

---

## E10. Reports

### S-A0 · Yield report
**Size:** S · **Priority:** P2 · **Depends on:** S-23 · **Persona:** PH

> **As** the Plant Head,
> **I want to** analyse yield by line, shift and date range,
> **so that** I can review performance with my team.

**Acceptance criteria**
1. Group by **Machine / Stage / Shift / Day** with totals: input, output, waste, yield %, and the gap vs target.
2. CSV export and a print view.

### S-A1 · Purchase register with average rate per grade
**Size:** S · **Priority:** P2 · **Depends on:** S-16 · **Persona:** PO, PH

> **As** the Purchase Officer,
> **I want** a register of all scrap and non-scrap purchases with average rates,
> **so that** I can review buying performance.

**Acceptance criteria**
1. Bill-level and grade-level views, with **weighted average ₹/kg per grade** for the period and the registered/unregistered split.
2. Filters and CSV export.

### S-A2 · Sales register
**Size:** S · **Priority:** P2 · **Depends on:** S-75 · **Persona:** SD, PH

> **As** Sales,
> **I want** an invoice-wise register with GST breakup,
> **so that** accounts can reconcile.

**Acceptance criteria**
1. Columns: invoice no., date, customer, GSTIN, taxable value, CGST, SGST, IGST and total. Totals row.
2. Includes scrap invoices, with a type filter.

### S-A3 · Downtime report
**Size:** S · **Priority:** P3 · **Depends on:** S-22 · **Persona:** PH

> **As** the Plant Head,
> **I want** downtime by machine and reason,
> **so that** maintenance can be prioritised.

**Acceptance criteria**
1. A pivot of machine × reason in minutes, with totals and percentages.

---

## E11. Demo Readiness

### S-B0 · Demo-ready seed: a believable plant on day one
**Size:** M · **Priority:** P1 · **Depends on:** S-15, S-21, S-74 (finalised last) · **Persona:** Presenter

> **As** the presenter,
> **I want** the seed data to tell a story when the demo opens,
> **so that** every step in the demo script works with no setup.

**Acceptance criteria**
1. The seed puts the system in the exact starting state for demo script steps 1–11 (scope doc §12):
   - Wash Line 2 under target
   - Clear PET bales low on stock
   - The truck from "Gupta Traders, Rudrapur" ready to arrive
   - One SO for printed cement bags awaiting production
   - Scrap Yard holding labels and caps
   - 2 pending approvals
2. All seed dates are **relative to today**, so the demo never looks stale.
3. "Reset demo data" returns to this exact state in under 1 second.

### S-B1 · Client branding and theming
**Size:** S · **Priority:** P1 · **Depends on:** S-00 · **Persona:** Presenter

> **As** the presenter,
> **I want** the app in Pashupati's logo and colours,
> **so that** the client sees their own system.

**Acceptance criteria**
1. A single theme config: logo (SVG/PNG), primary and accent colours as Tailwind CSS variables, and the company names and GSTINs per plant (placeholder GSTINs).
2. Used in the login, top bar, all print previews and the favicon.
3. **Blocked on the client logo.** Use a neutral placeholder until it arrives (Open Question #1).

### S-B2 · Guided demo mode
**Size:** M · **Priority:** P3 · **Depends on:** S-B0 · **Persona:** Presenter

> **As** the presenter,
> **I want** an optional step-by-step demo guide,
> **so that** anyone on our team can run the pitch smoothly.

**Acceptance criteria**
1. A floating "Demo guide" panel lists the 11 script steps. Clicking a step switches the role and plant and navigates to the right screen.
2. Steps tick themselves off when the expected action happens (for example, a GRN created).

### S-B3 · Global search
**Size:** S · **Priority:** P3 · **Depends on:** S-01 · **Persona:** All

> **As** any user,
> **I want to** search by vehicle no., document no. or party name from the top bar,
> **so that** I can jump to a record instantly.

**Acceptance criteria**
1. Ctrl+K opens a command palette. Results are grouped by type (Receipts, Gate Passes, Lots, SOs, Invoices, Parties), and selecting one navigates to it.

---

## 13. Dependency Map and Parallel Waves

```
Wave 0 (serial):   S-00 ──► S-01
                      └──► S-B1

Wave 1 (parallel, after S-01):
   S-10  S-19  S-20  S-40  S-70  S-90  S-B3

Wave 2:
   S-11 (S-10)   S-18 (S-10)   S-80 (S-10)
   S-21 (S-20)   S-60 (S-20)
   S-41 S-42 S-43 S-44 (S-40)
   S-71 S-72 (S-70, S-90)      S-91 (S-90)

Wave 3:
   S-12 (S-11)   S-22 S-23 S-24 S-30 S-50 (S-21)
   S-81 (S-80)   S-82 S-83 (S-80)
   S-61 S-64 (S-60)   S-73 (S-72)   S-76 (S-40, S-90, S-70)

Wave 4:
   S-13 (S-12)   S-51 S-52 (S-50)   S-53 (S-50, S-22)
   S-25 S-55 S-A0 S-A3   S-62 (S-61, S-10)   S-63 (S-72, S-60)
   S-74 (S-72, S-40, S-30)   S-54 (S-90, S-43, S-80)

Wave 5:
   S-14 (S-13)   S-31 (S-62)   S-75 (S-74)

Wave 6:
   S-15 (S-14, S-90) ──► S-16 ──► S-17, S-A1
   S-A2 (S-75)

Wave 7 (finishing):
   S-B0 ──► S-B2
```

**Critical path for the demo:** S-00 → S-01 → S-10 → S-11 → S-12 → S-13 → S-14 → S-15 → S-16 → S-B0.
Put the strongest agent on this chain. Everything else hangs off it in parallel.

---

## 14. Story Status Board

| ID | Title | Epic | Size | Pri | Depends on | Status | Agent |
|---|---|---|---|---|---|---|---|
| S-00 | Walking skeleton | E0 | M | P1 | none | To Do | |
| S-01 | Domain contracts, UI kit, stock ledger | E0 | M | P1 | S-00 | To Do | |
| S-10 | Gate: truck IN (mobile) | E1 | M | P1 | S-01 | To Do | |
| S-11 | Weighbridge gross/tare | E1 | S | P1 | S-10 | To Do | |
| S-12 | Sorting into grades | E1 | M | P1 | S-11 | To Do | |
| S-13 | Deductions | E1 | S | P1 | S-12 | To Do | |
| S-14 | Rate fixation + submit | E1 | M | P1 | S-13 | To Do | |
| S-15 | Approve rate → PO + GRN | E1 | L | P1 | S-14, S-90 | To Do | |
| S-16 | Purchase bill / self-invoice | E1 | M | P1 | S-15 | To Do | |
| S-17 | Dealer payments | E1 | S | P2 | S-16 | To Do | |
| S-18 | Scrap receipts list | E1 | S | P1 | S-10 | To Do | |
| S-19 | Dealer master + rate history | E1 | M | P2 | S-01 | To Do | |
| S-20 | Machine master + targets | E2 | S | P1 | S-01 | To Do | |
| S-21 | Shift production log | E2 | L | P1 | S-20 | To Do | |
| S-22 | Downtime entry | E2 | S | P2 | S-21 | To Do | |
| S-23 | Shift log list | E2 | S | P2 | S-21 | To Do | |
| S-24 | Lots list | E2 | S | P2 | S-21 | To Do | |
| S-25 | Line status board | E2 | M | P3 | S-20, S-21 | To Do | |
| S-30 | QC on lots | E3 | M | P1 | S-21 | To Do | |
| S-31 | QC on RM GRN | E3 | S | P2 | S-62 | To Do | |
| S-40 | Stock by zone | E4 | M | P1 | S-01 | To Do | |
| S-41 | Stock ledger | E4 | S | P2 | S-40 | To Do | |
| S-42 | Zone transfer | E4 | S | P2 | S-40 | To Do | |
| S-43 | Low-stock alerts | E4 | S | P2 | S-40 | To Do | |
| S-44 | Material issue | E4 | S | P3 | S-40 | To Do | |
| S-50 | Yield KPI tiles | E5 | M | P1 | S-21 | To Do | |
| S-51 | Yield chain funnel | E5 | M | P1 | S-50 | To Do | |
| S-52 | Yield trend | E5 | S | P2 | S-50 | To Do | |
| S-53 | Line-wise table | E5 | S | P1 | S-50, S-22 | To Do | |
| S-54 | Side panels | E5 | M | P1 | S-90, S-43, S-80 | To Do | |
| S-55 | Downtime reasons chart | E5 | S | P3 | S-22 | To Do | |
| S-60 | Laminators plant config + seed | E6 | M | P1 | S-01, S-20 | To Do | |
| S-61 | PR → PO (non-scrap) | E6 | M | P2 | S-60 | To Do | |
| S-62 | GRN against PO | E6 | M | P2 | S-61, S-10 | To Do | |
| S-63 | MTO production order | E6 | L | P1 | S-72, S-60 | To Do | |
| S-64 | MTS packaging | E6 | S | P3 | S-60, S-21 | To Do | |
| S-70 | Customers + price list | E7 | M | P1 | S-01 | To Do | |
| S-71 | Quotes | E7 | M | P2 | S-70 | To Do | |
| S-72 | Sales order + discount approval | E7 | M | P1 | S-70, S-90 | To Do | |
| S-73 | SO status tracker | E7 | S | P2 | S-72 | To Do | |
| S-74 | Dispatch + outward gate pass | E7 | L | P1 | S-72, S-40, S-30 | To Do | |
| S-75 | GST invoice | E7 | M | P1 | S-74 | To Do | |
| S-76 | Scrap sales | E7 | M | P2 | S-40, S-90, S-70 | To Do | |
| S-80 | Gate dashboard | E8 | M | P1 | S-10 | To Do | |
| S-81 | Mark OUT with doc check | E8 | S | P1 | S-80 | To Do | |
| S-82 | Returnable gate pass | E8 | M | P2 | S-80, S-90 | To Do | |
| S-83 | Gate pass register | E8 | S | P2 | S-80 | To Do | |
| S-90 | Approvals inbox framework | E9 | M | P1 | S-01 | To Do | |
| S-91 | Approval history | E9 | S | P2 | S-90 | To Do | |
| S-A0 | Yield report | E10 | S | P2 | S-23 | To Do | |
| S-A1 | Purchase register | E10 | S | P2 | S-16 | To Do | |
| S-A2 | Sales register | E10 | S | P2 | S-75 | To Do | |
| S-A3 | Downtime report | E10 | S | P3 | S-22 | To Do | |
| S-B0 | Demo-ready seed | E11 | M | P1 | S-15, S-21, S-74 | To Do | |
| S-B1 | Branding + theming | E11 | S | P1 | S-00 | To Do | |
| S-B2 | Guided demo mode | E11 | M | P3 | S-B0 | To Do | |
| S-B3 | Global search | E11 | S | P3 | S-01 | To Do | |

**Totals:** 57 stories. P1: 29 · P2: 21 · P3: 7.

---

## 15. Release Plan (PO recommendation)

| Release | Goal | Stories |
|---|---|---|
| **R1: "Scrap to Stock"** | Show the post-facto PO flow end to end on Polytex. This alone is a strong demo | S-00, S-01, S-B1, S-10–S-16, S-18, S-20, S-21, S-22, S-30, S-40, S-90, S-50, S-51, S-53 |
| **R2: "Stock to Cash"** | Sales, dispatch, invoice and gate out | S-70, S-72, S-74, S-75, S-80, S-81, S-54, S-43 |
| **R3: "Two Plants"** | Laminators and made-to-order bags | S-60, S-63, S-76, S-82, S-B0 |
| **R4: Polish** | Reports, history, extras | All remaining P2 / P3 |

**Demo-ready after R3.** R1 alone is enough for a first "sneak peek" with the client.
The exact build sequence is in [ERP_Implementation_Order.md](ERP_Implementation_Order.md).

---

## 16. Open Questions that Block Stories

| Question (scope doc §14) | Blocks | Default used until answered |
|---|---|---|
| #1 Logo and colours | S-B1 | Neutral placeholder |
| #2 Scrap grades | S-12 | Clear / Green / Brown / Mixed / Rejects |
| #3 Deduction rules | S-13 | Both % and fixed kg supported |
| #4 Rate approval threshold | S-14 | 5% above today's average |
| #5 Unregistered dealer GST | S-16 | Self-invoice with RCM badge |
| #6 Shift timings | S-21 | 3 × 8h (A 06–14, B 14–22, C 22–06) |
| #7 Target yields | S-20 | Wash about 85%, spinning about 96% |
| #8 Bale size | S-60 | Configurable per item, default 500 |
| #9 Discount threshold | S-72 | 3% below list |

Agents **don't wait** on these questions. They build with the defaults and keep every value configurable.
