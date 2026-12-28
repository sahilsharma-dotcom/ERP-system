# Test Cases: E4 Warehouse & Inventory and E5 Plant Head Dashboard

Conventions: [README.md](README.md) · Default fixture: `production` · Default plant: PLX

---

## S-40 · Stock by zone

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S40-01 | C | 1 | Render with the Bale Yard at 90,000 kg (3 items) and WIP at 12,000 kg | Five zone cards. Bale Yard shows "90.00 MT · 3 items". WIP shows "12.00 MT" |
| TC-S40-02 | C | 1 | A zone with no stock | The card shows "0.00 MT · 0 items" (not hidden) |
| TC-S40-03 | C | 2 | Click Bale Yard | The table shows item, grade, qty (kg), alternative-UOM qty, lots count and last movement date |
| TC-S40-04 | U | 2 | `toAltUom(90000, item with 1 bale = 250 kg)` | `360 bales` |
| TC-S40-05 | U | 2 | An item with no alternative UOM | Returns `null`. The cell shows "—" |
| TC-S40-06 | C | 3 | A held lot of 2,000 kg in WIP (WIP total 12,000) | The row shows a lock icon. "Available" = 10,000 and "On hand" = 12,000 |
| TC-S40-07 | C | 4 | Toggle "Group by lot" | One row per lot, with the lot no. column |
| TC-S40-08 | U | 5 | Architecture test | The stock screen gets its numbers only from `api.inventory.*`, which calls `getStock` (spy) |
| TC-S40-09 | C | 5 | With the screen open, post a +1,000 movement through `api` | The Bale Yard card updates to 91.00 MT |

---

## S-41 · Item stock ledger

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S41-01 | U | 1 | Movements +1,000 (GRN), −400 (SHIFT_LOG), +200 (ZT) | Ledger rows in date order with running balances of 1,000 / 600 / 800 |
| TC-S41-02 | C | 1 | Click the document number on a row | Navigates to that document (GRN, shift log, transfer) |
| TC-S41-03 | U | 3 | Range 10-Dec to 20-Dec with movements before, inside and after it | Opening = the balance at the end of 09-Dec. Closing = opening + the movements in range. Movements outside the range are excluded |
| TC-S41-04 | C | 2 | Filter by zone and by grade | Only matching movements. The balances are recalculated for that filter |

---

## S-42 · Zone transfer

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S42-01 | C | 1 | Pick an item, grade and from-zone | Shows the available qty |
| TC-S42-02 | U | 2 | Transfer 300 kg reusable WIP → Bale Yard | Two movements (−300 WIP, +300 Bale Yard) under one document `PLX/ZT/26-27/0001` |
| TC-S42-03 | U | 3 | From = To | Validation error |
| TC-S42-04 | U | 3 | Qty above available | `InsufficientStockError`. Nothing is posted |
| TC-S42-05 | U | 3 | A lot that is on HOLD | `LotBlockedError` |
| TC-S42-06 | U | 2 | An injected failure on the 2nd movement | The 1st movement is rolled back (atomic) |

---

## S-43 · Low-stock alerts

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S43-01 | U | 1 | `avgDailyConsumption(item)` with 7 days of shift-log input totalling 350,000 kg | `50,000 kg/day` |
| TC-S43-02 | U | 1 | An item with no shift logs | Uses the seeded `avgDailyConsumption` value |
| TC-S43-03 | U | 2 | `daysOfCover(90000, 50000)` | `1.8` |
| TC-S43-04 | U | 2 | `coverBand(1.99)` / `(2.0)` / `(4.99)` / `(5.0)` | `RED` / `AMBER` / `AMBER` / `OK` |
| TC-S43-05 | U | 2 | An item with consumption 0 | `daysOfCover = Infinity`. Not listed unless below the minimum stock |
| TC-S43-06 | U | 2 | Stock below `minStock` but with cover ≥ 5 days | Still listed (flag `BELOW_MIN`) |
| TC-S43-07 | C | 2 | The alerts list | Sorted by days of cover, ascending. Shows item, stock, days of cover (1 decimal), minimum and a coloured band |
| TC-S43-08 | U | 3 | `api.inventory.lowStock({ limit: 3 })` | Returns at most 3, the worst first |
| TC-S43-09 | U | 4 | `demo` fixture | Clear PET bales cover is between 1.7 and 1.9 days |

---

## S-44 · Material issue

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S44-01 | C | 1 | The item dropdown | Lists only `CONSUMABLE` items in Stores |
| TC-S44-02 | U | 2 | Issue 5 nos to Grinder 1 | −5 from Stores. Document `PLX/MI/26-27/0001` linked to the machine |
| TC-S44-03 | U | 2 | Issue above stock / with no machine | `InsufficientStockError` / validation error |

---

## E5 shared calculations (`modules/dashboard/logic.ts`, owned by S-50)

Plant config defines `firstStage` (PLX: Bale Opening) and `finalStages` (PLX: Fibre Spinning, Extrusion).

| ID | Lvl | Test | Expected |
|---|---|---|---|
| TC-E5-01 | U | `kpis(logs)`: first-stage input 100,000 kg. Final-stage output 80,000. Sellable scrap 8,000. Reusable 2,000 | Input 100.00 MT · Output 80.00 MT · Yield **80.0%** · Process loss **10.0%** (= input − output − scrap − reusable) · Scrap **8.00 MT** |
| TC-E5-02 | U | `kpis([])` | All values are `null`. Tiles show "—", not NaN or 0% |
| TC-E5-03 | U | `periodRange('SHIFT', 10:00 23-Dec)` / `'TODAY'` / `'MTD'` | 06:00–14:00 on 23-Dec / 00:00 23-Dec to now / 00:00 01-Dec to now |
| TC-E5-04 | U | `previousPeriod` for SHIFT A 23-Dec / TODAY / MTD | Shift C of 22-Dec / 22-Dec / the same days of November (01–23 Nov) |

---

## S-50 · Yield KPI tiles

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S50-01 | C | 1 | Render the dashboard as PH with the `production` fixture | 5 KpiTiles: Input processed, Output, Overall yield %, Process loss %, Scrap generated |
| TC-S50-02 | C | 1 | Yield 80.0% against a target of 83% | The yield tile is amber or red as per `yieldBand`. The target is shown |
| TC-S50-03 | C | 2 | Toggle Current shift / Today / MTD | Values change to the fixture's expected values for each period |
| TC-S50-04 | C | 3 | Yield today 80.0% vs yesterday 82.0% | The delta shows "−2.0 pts" in red. For process loss an increase is red and a decrease is green |
| TC-S50-05 | C | 4 | With the dashboard open, submit a shift log | The tiles update without a reload |
| TC-S50-06 | C | — | Plant switched to PLM | The tiles use PLM's first and final stages (Mixing / Baling) |

---

## S-51 · Yield chain funnel

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S51-01 | U | 2 | `stageChain(logs)` with stage outputs 100 → 96 → 95 → 84 → 83 → 80 MT | Stage yields 96.0, 99.0, 88.4, 98.8, 96.4% and losses 4, 1, 11, 1, 3 MT |
| TC-S51-02 | U | 2 | `worstStage(chain, targets)` with the targets Hot Wash 90 and every other stage 95 | Hot Wash: gap −1.6, the only negative gap (Sorting +1.0, Grinding +4.0, Drying +3.8, Spinning +1.4) |
| TC-S51-03 | C | 1 | Render | One bar per stage in process order, each labelled with its MT. The worst stage is highlighted |
| TC-S51-04 | C | 3 | Change the period toggle | The chain recalculates (same toggle state as S-50) |
| TC-S51-05 | C | 4 | Click the Hot Wash bar | Navigates to the shift logs with `?stage=HOT_WASH` and the current period applied |
| TC-S51-06 | U | — | A stage with no logs in the period | Shown as "No data", which doesn't break the chain math for the other stages |

---

## S-52 · Yield trend (30 days)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S52-01 | U | 1 | `dailyYieldSeries(stage HOT_WASH, 30 days)` | One series per machine in that stage, each with 30 points (a day with no log is `null`, not 0) |
| TC-S52-02 | C | 1 | Render | The stage dropdown, the lines and a dashed target line |
| TC-S52-03 | C | 2 | Click a legend item | That series is hidden. Clicking again shows it |

---

## S-53 · Line-wise table (current shift)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S53-01 | C | 1 | Render with logs for 4 machines in the current shift | Columns: Machine, Stage, Input, Output, Yield %, Target, Gap, Downtime, Supervisor |
| TC-S53-02 | U | 2 | `sortByGap(rows)` with gaps +1.0, −4.3, −0.5 | Order: −4.3, −0.5, +1.0 |
| TC-S53-03 | C | 3 | A machine with no log this shift | The row shows "Not logged" and is sorted after the logged rows |
| TC-S53-04 | C | 1 | Downtime column | The sum of the S-22 rows for that log |

---

## S-54 · Side panels

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S54-01 | C | 1 | 7 pending approvals | Shows the count 7 and the top 5 (oldest first). Clicking one opens its approval detail |
| TC-S54-02 | C | 2 | 3 trucks inside, the oldest in for 3 h 10 min | "3 inside", and the oldest is shown with its vehicle no. and time |
| TC-S54-03 | C | 3 | Low stock | The top 3 from `api.inventory.lowStock({ limit: 3 })` |
| TC-S54-04 | C | 4 | Dispatches due today = 2 | Shows 2. Clicking opens the dispatch plan |
| TC-S54-05 | C | 4 | The dispatch api is not registered (S-74 not done) | The panel shows "Coming soon". No error |
| TC-S54-06 | C | 5 | One panel's api rejects | That panel shows its empty/error state. The other 3 panels still render |

---

## S-55 · Downtime reasons chart

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S55-01 | U | 1 | `downtimeByReason(last 7 days)` | Minutes summed per reason, sorted descending. Rows older than 7 days are excluded |
| TC-S55-02 | C | 1 | Filter stage = Hot Wash | Only Hot Wash machines' downtime |
