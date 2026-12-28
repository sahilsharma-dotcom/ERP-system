# Test Cases: E2 Production and E3 Quality

Conventions: [README.md](README.md) · Default fixture: `production` · Default plant: PLX

Standard shift log: **Wash Line 2** (target 85%), input **12,400 kg** Clear PET bales from the Bale Yard → output **10,250 kg** Natural flakes. Waste: labels/caps 1,100 (sellable), sludge 750 (disposal), reusable 300.

---

## S-20 · Machine master + target yields

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S20-01 | C | 1 | The machine list for PLX | Grouped by stage in process order: Bale Opening, Sorting, Grinding, Hot Wash, Drying, Fibre Spinning, Extrusion |
| TC-S20-02 | C | 2 | The columns | Code, Name, Stage, Capacity (kg/hr), Target yield %, Status |
| TC-S20-03 | C | 3 | As PH: edit Wash Line 2's target to 86 and save | Saved through `api.machines.update`. The list shows 86% |
| TC-S20-04 | C | 3 | As SS: open the list | Target and status are read-only (no edit control) |
| TC-S20-05 | U | 3 | `updateMachine` with target 101, −1 or 85.555 | Validation error (0–100, at most 1 decimal) |
| TC-S20-06 | U | 3 | `updateMachine` as a non-PH role | `ForbiddenError` |
| TC-S20-07 | U | 4 | Seed | Every Hot Wash line target is between 83 and 87. Every Fibre Spinning target is between 95 and 97 |

---

## S-21 · Shift production log

### Rules (`modules/production/logic.ts`)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S21-01 | U | 1 | `shiftFor(time)` at 06:00 / 13:59 / 14:00 / 21:59 / 22:00 | A / A / B / B / C |
| TC-S21-02 | U | 1 | `shiftFor('2026-12-24T02:00+05:30')` | `{ shift: 'C', shiftDate: '2026-12-23' }` (shift C belongs to the day it started) |
| TC-S21-03 | U | 5 | `yieldPct(10250, 12400)` | `82.66` (2 decimals). Displayed as `"82.7%"` |
| TC-S21-04 | U | 5 | `yieldPct(x, 0)` | Throws (input must be > 0) |
| TC-S21-05 | U | 5 | `yieldBand(85.0, 85)` / `(84.9, 85)` / `(82.0, 85)` / `(81.9, 85)` | `GREEN` / `AMBER` / `AMBER` / `RED` |
| TC-S21-06 | U | 5 | `unaccounted(12400, 10250, waste 2150)` | `0 kg, 0%` |
| TC-S21-07 | U | 5 | `unaccounted(12400, 10250, waste 1800)` | `350 kg, 2.82%`. `remarkRequired: true` |
| TC-S21-08 | U | 5 | Unaccounted exactly 248 kg (2.00%) | `remarkRequired: false` (only **> 2%** requires a remark) |
| TC-S21-09 | U | 5 | Output + waste > input | Validation error "Output and waste exceed input" |

### Form behaviour

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S21-10 | C | 1 | Open the form at the frozen time 10:00 | Date 23-Dec-2026 and shift **A** are pre-selected |
| TC-S21-11 | C | 1 | Machine dropdown | Lists only PLX machines |
| TC-S21-12 | C | 2 | Pick Wash Line 2 | The input item options are the Hot Wash stage inputs (PET bales by grade). The available stock "Bale Yard: 90,000 kg" is shown for the chosen grade |
| TC-S21-13 | C | 3 | Pick Wash Line 2 | The output item options are flakes (Natural / Green / Brown) |
| TC-S21-14 | C | 4 | Add 3 waste lines | Each has kg and a type selector: Sellable scrap / Reusable / Disposal |
| TC-S21-15 | C | 5 | Enter the standard values | A live yield of "82.7%" in amber against a target of 85%. Unaccounted 0 kg |
| TC-S21-16 | C | 5 | Waste total 1,800 instead | Unaccounted 350 kg (2.8%). The remark field becomes required. Submit is blocked until it is filled |
| TC-S21-17 | E | 8 | Viewport 375px | Numeric inputs have `inputmode="decimal"`. The submit button stays visible (sticky) while scrolling. Touch targets are ≥ 44px |

### Posting

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S21-18 | U | 6 | `submitShiftLog(standard)` | Bale Yard Clear −12,400. WIP Natural flakes +10,250 under a **new lot** `PLX/LOT/26-27/0001`, QC `PENDING`. Scrap Yard labels/caps +1,100. WIP reusable +300. **No movement** for the 750 disposal |
| TC-S21-19 | U | 6 | Every movement from TC-S21-18 | `refType: 'SHIFT_LOG'` and `refId` = the log id |
| TC-S21-20 | U | 6 | Input 95,000 kg with only 90,000 in stock | Throws `InsufficientStockError`. Nothing is posted |
| TC-S21-21 | U | 7 | Submit Wash Line 2 / 23-Dec / A twice | The second call throws `DuplicateShiftLogError` |
| TC-S21-22 | U | 7 | The same machine and date in shift B | Allowed |
| TC-S21-23 | U | 7 | Edit a log while its lot is QC `PENDING` (output 10,250 → 10,000) | Allowed. The old movements are reversed and new ones posted. The net stock effect is correct (WIP flakes = 10,000) |
| TC-S21-24 | U | 7 | Edit a log after its lot was QC-passed | Throws `ShiftLogLockedError` |
| TC-S21-25 | U | — | Submit as role GS | `ForbiddenError`. SS and PH are allowed |
| TC-S21-26 | E | 1–6 | SS logs the standard shift on mobile. Then, logged in as SK, open stock | The Bale Yard is down 12,400 and WIP shows the new lot |

---

## S-22 · Downtime in the shift log

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S22-01 | C | 1 | Add a downtime row | Has minutes, reason (seeded list of 7 reasons: Screen choke, Power cut, Raw material shortage, Mechanical breakdown, Changeover, Planned maintenance, Other) and remark |
| TC-S22-02 | C | 1 | Reason "Other" with an empty remark | The remark is required |
| TC-S22-03 | U | 2 | Rows of 300 + 180 = 480 min | Valid |
| TC-S22-04 | U | 2 | Rows of 300 + 181 = 481 min | Validation error "Downtime cannot exceed 480 min per shift" |
| TC-S22-05 | U | 2 | A row with 0 or negative minutes | Validation error |
| TC-S22-06 | U | 3 | `api.production.downtime({ from, to, machineId? })` | Returns the stored rows with machine, shift, date and reason |

---

## S-23 · Shift log list

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S23-01 | C | 1 | The list with the fixture | Columns: Date, Shift, Machine, Input, Output, Waste, Yield %, Downtime, Supervisor, Lot |
| TC-S23-02 | C | 1 | A yield cell | Coloured by `yieldBand` against that machine's target |
| TC-S23-03 | C | 2 | Filter "Below target only" | Only rows with yield < target |
| TC-S23-04 | C | 2 | Filter stage Hot Wash + machine Wash Line 2 + the last 7 days | Only matching rows. The count matches `api` |
| TC-S23-05 | C | 3 | Click a row | A read-only detail with the linked stock movements and a lot link |
| TC-S23-06 | U | 4 | Fixture | 30 days × 3 shifts × every PLX machine. Wash Line 2's 30-day average yield is between 80.5 and 81.5 (about 4 points under target). Every other line is within ±2 of its target |

---

## S-24 · Lots list

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S24-01 | C | 1 | The lot list | Lot no., item, grade, kg, produced date and shift, machine, QC chip, current zone, remaining kg |
| TC-S24-02 | U | 1 | `lotRemaining(lotId)` after 3,000 kg of a 10,250 kg lot is dispatched | `7250` |
| TC-S24-03 | C | 2 | Lot detail | Origin shift log link, QC history (newest first) and movements |

---

## S-25 · Line status board

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S25-01 | C | 1 | Render the board | One tile per PLX machine, grouped under stage headings |
| TC-S25-02 | C | 1 | Machine status Running / Idle / Breakdown | The tile colour classes differ for each. The tile shows the current shift's yield and output kg, or "Not logged" |
| TC-S25-03 | C | 2 | Click a tile | Opens that machine's latest shift log |
| TC-S25-04 | C | 3 | With the board rendered, submit a shift log through `api` | The tile updates without a remount or reload |

---

## S-30 · QC on lots

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S30-01 | C | 1 | The QC Pending queue with 3 pending lots | Oldest first. The nav badge shows 3 |
| TC-S30-02 | U | 2 | `qcDecide(lot, 'PASS', remarks '')` | Allowed with no remarks. Inspector and timestamp are stored |
| TC-S30-03 | U | 2 | `qcDecide(lot, 'FAIL' or 'HOLD', '')` | Validation error (a remark is required) |
| TC-S30-04 | U | 3 | PASS on a **finished good** lot (rPSF fibre in WIP) | Moves from WIP to the FG Godown (−/+ movements with `refType: 'QC'`). Lot QC = `PASSED` |
| TC-S30-05 | U | 3 | PASS on a WIP-only item lot (flakes going on to spinning) | QC = `PASSED`. **No zone move** |
| TC-S30-06 | U | 4 | HOLD, then try `postStockMovement` out of that lot (issue or dispatch) | Throws `LotBlockedError` |
| TC-S30-07 | U | 4 | `getStock({ available: true })` with a held lot of 2,000 kg | Excludes the 2,000 |
| TC-S30-08 | U | 5 | FAIL with action `REWORK` | The lot stays in WIP with `rework: true`. QC = `FAILED` |
| TC-S30-09 | U | 5 | FAIL with action `SCRAP` | Moves the lot's qty to the Scrap Yard (as a scrap item). QC = `FAILED` |
| TC-S30-10 | U | 6 | HOLD → PASS | Allowed. The block is lifted. History has 2 entries |
| TC-S30-11 | U | 6 | PASS → HOLD | Throws (a passed lot is final in the prototype) |
| TC-S30-12 | C | 1 | After a decision | The lot leaves the queue and the badge decreases |
| TC-S30-13 | E | — | Tablet 768px: QC passes a fibre lot | The FG Godown shows the lot after a reload |

---

## S-31 · QC on purchased raw material

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S31-01 | C | 1 | A GRN from S-62 with QC pending | Appears under the "Raw material" tab of the QC queue, not under "Lots" |
| TC-S31-02 | U | 1 | Stock of a QC-pending GRN | Excluded from available stock |
| TC-S31-03 | U | 2 | PASS | The RM Store stock becomes available |
| TC-S31-04 | U | 2 | FAIL | GRN lines are marked `REJECTED_RETURN`. Stock is not available. Nothing else happens |
