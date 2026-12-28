# Test Cases: E1 Scrap Procurement (post-facto PO)

Conventions: [README.md](README.md) · Default fixture: `procurement` · Default plant: PLX

### Status machine (shared by S-10 – S-17)

`AT_GATE → WEIGHED_GROSS → UNLOADED → WEIGHED_TARE → SORTED → DEDUCTED → RATE_PENDING_APPROVAL → APPROVED → BILLED → PAID`, with `RATE_PENDING_APPROVAL → REJECTED → RATE_PENDING_APPROVAL`.

| ID | Lvl | Test | Expected |
|---|---|---|---|
| TC-E1-SM-01 | U | `canTransition(from, to)` for every pair in the chain above | `true` only for the listed transitions |
| TC-E1-SM-02 | U | `canTransition('AT_GATE', 'APPROVED')` and `('APPROVED', 'SORTED')` | `false` (no skipping, no going back after approval) |
| TC-E1-SM-03 | U | Any api call that changes status illegally | Throws `InvalidTransitionError`. The receipt is unchanged |

The owner of `logic/status.ts` is **S-10**. Later stories add their transitions and tests to it.

---

## S-10 · Gate security marks a scrap truck IN

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S10-01 | U | 2 | `isValidVehicleNo` on `UK06AB1234`, `DL1CAB1234`, `UP25T5678` | `true` |
| TC-S10-02 | U | 2 | `isValidVehicleNo` on `12AB`, `UK06AB12345`, `UK06-AB-1234`, `""` | `false` |
| TC-S10-03 | U | 2 | `normaliseVehicleNo(' uk06ab1234 ')` | `"UK06AB1234"` |
| TC-S10-04 | U | 2 | `isValidMobile` on `9876543210` / `987654321` / `98765432101` / `abcdefghij` | `true` / `false` / `false` / `false` |
| TC-S10-05 | C | 1 | Render the gate home as GS at 375px with 3 trucks inside (fixture) | The "+ Truck IN" button is visible and the "Inside plant" list shows 3 vehicles |
| TC-S10-06 | C | 2 | Type `uk06ab1234` into the vehicle field | The field shows `UK06AB1234` |
| TC-S10-07 | C | 2 | Submit with an empty vehicle no. and no dealer | Errors on both fields. Nothing is created |
| TC-S10-08 | C | 2 | The dealer dropdown: type "Gup" | "Gupta Traders, Rudrapur" is suggested |
| TC-S10-09 | C | 2 | Quick-add a dealer (name "New Kabadi", mobile, town "Bareilly", unregistered) | The dealer is created through `api.parties.create`, is auto-selected in the form, and is listed in the dealer master (S-19) data |
| TC-S10-10 | C | 2 | Attach a photo (mock) | A thumbnail placeholder is shown. The receipt stores `photoRef` |
| TC-S10-11 | U | 3 | `api.gate.truckIn({ vehicle: 'UK06AB1234', dealerId: 'D-01', … })` | Creates gate pass `PLX/GPI/26-27/0001` (type INWARD) and a scrap receipt with status `AT_GATE`, linked both ways (`receipt.gatePassId`, `gatePass.refId`). `inAt` = the frozen clock time |
| TC-S10-12 | C | 4 | After a successful save | Redirect to the gate home. `UK06AB1234` is at the top of "Inside plant" with an elapsed time of "0 min". Advancing the timers by 65 minutes shows "1 h 5 min" |
| TC-S10-13 | U | 5 | `truckIn` for `UK06AB1234` while it is already inside | Throws `VehicleAlreadyInsideError`. No new documents |
| TC-S10-14 | U | 5 | The same vehicle after it was marked OUT | Allowed. A new pass and a new receipt are created |
| TC-S10-15 | C | 6 | Log in as SD and go to the gate IN route | Not available. As PH: available |
| TC-S10-16 | E | 1–4 | Mobile 375px: GS taps + Truck IN, fills the form, saves, reloads | The truck is still listed as inside after the reload |

---

## S-11 · Weighbridge gross / tare → net

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S11-01 | C | 1 | Receipts in `AT_GATE` (2) and `UNLOADED` (1) | The "Awaiting Gross" list shows 2 and "Awaiting Tare" shows 1 |
| TC-S11-02 | U | 2 | `recordGross(receiptId, 18450)` | Status `WEIGHED_GROSS`. `gross = 18450`. A weigh slip no. is generated (`PLX/WS/26-27/0001`) and the time is set |
| TC-S11-03 | U | 4 | `netWeight(18450, 6200)` | `12250` |
| TC-S11-04 | U | 2 | `recordGross` with 999 / 60,001 / 12,345.5 / -5 | Each throws a validation error (range 1,000–60,000, integer only) |
| TC-S11-05 | U | 2 | `recordGross` with 1,000 and 60,000 | Accepted (boundaries are inclusive) |
| TC-S11-06 | U | 3 | `markUnloaded` on `WEIGHED_GROSS` | Status `UNLOADED` |
| TC-S11-07 | U | 3 | `markUnloaded` on `AT_GATE` | Throws `InvalidTransitionError` |
| TC-S11-08 | U | 4 | `recordTare(receiptId, 6200)` on an `UNLOADED` receipt with gross 18,450 | Status `WEIGHED_TARE`. `net = 12250` is stored |
| TC-S11-09 | U | 4 | `recordTare` with 18,450 (= gross) or 19,000 (> gross) | Throws `TareNotLessThanGrossError` |
| TC-S11-10 | C | 4 | Enter tare 19,000 in the UI | An inline error. The save button is disabled |
| TC-S11-11 | C | 5 | Open the weigh slip after tare | Shows the vehicle, dealer, gross 18,450 kg, tare 6,200 kg, net 12,250 kg and both timestamps |
| TC-S11-12 | C | 6 | Click "Capture from weighbridge" (with `Math.random` stubbed) | The field is filled with an integer within the valid range. The user can still overwrite it |
| TC-S11-13 | C | — | Role SK opens the weighbridge | "Mark Unloaded" is visible. The gross and tare inputs are hidden or disabled |

---

## S-12 · Sort net weight into grades

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S12-01 | C | 1 | Open a `WEIGHED_TARE` receipt detail | The Stepper shows 8 steps with "Sorting" current, and Gate and Weighment done |
| TC-S12-02 | C | 2 | The sorting step | 5 rows: Clear, Green, Brown, Mixed, Rejects |
| TC-S12-03 | U | 3 | `sortingVariance(net 12250, rows summing to 12250)` | `{ diffKg: 0, withinTolerance: true }` |
| TC-S12-04 | U | 3 | Rows summing to 12,300 (diff +50, 0.41%) | `withinTolerance: true` |
| TC-S12-05 | U | 3 | Rows summing to 12,311 (diff +61, 0.498%) / 12,312 (diff +62, 0.506%) | `true` / `false` (the tolerance is ±0.5% of net) |
| TC-S12-06 | U | 3 | Rows summing to 12,180 (diff −70, 0.57%) | `false` |
| TC-S12-07 | C | 3 | Type the standard sorting values | The live counter shows "Sorted 12,250 / Net 12,250 kg" in the OK state |
| TC-S12-08 | C | 3 | Values summing to 12,400 | The counter turns red with a message. Save is disabled |
| TC-S12-09 | U | 4 | `saveSorting` with valid rows | Status `SORTED`. Grade rows are stored |
| TC-S12-10 | U | 3 | `saveSorting` with a negative kg in any row | Throws a validation error |
| TC-S12-11 | U | 5 | `saveSorting` again while `DEDUCTED` or `RATE_PENDING_APPROVAL` | Allowed. The status goes back to `SORTED` (later steps need redoing) |
| TC-S12-12 | U | 5 | `saveSorting` on an `APPROVED` receipt | Throws `ReceiptLockedError` |
| TC-S12-13 | C | 5 | Open the sorting step on an `APPROVED` receipt | All inputs are read-only |

---

## S-13 · Deductions → accepted weight

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S13-01 | U | 3 | `acceptedKg(8100, { moisture: 3, labels: 2, dirt: 0 }, fixed 0)` | `7695` |
| TC-S13-02 | U | 3 | The same with fixed 20 kg | `7675` |
| TC-S13-03 | U | 3 | `acceptedKg(100, { moisture: 50 }, fixed 80)` | `0` (floored, never negative) |
| TC-S13-04 | U | 3 | `acceptedKg(2400, {}, 0)` | `2400` |
| TC-S13-05 | U | 3 | Rounding: `acceptedKg(1501, { moisture: 3 })` | `1455.97` gives **1,456** (rounded to whole kg, half up) |
| TC-S13-06 | U | 1 | Any % below 0 or above 100, or a negative fixed kg | Validation error |
| TC-S13-07 | C | 2 | Type 3 in "Moisture %" under "Apply to all grades" | Every grade row's moisture field shows 3 |
| TC-S13-08 | C | 4 | Open deductions for the standard sorting | The Rejects row defaults to 100% (accepted 0). The other rows default to 0% |
| TC-S13-09 | C | 4 | Override Rejects to 40% | Accepted Rejects = 150 kg |
| TC-S13-10 | C | 5 | Clear 3%+2%+20 kg, all others 0, Rejects 100% | The summary shows deducted 425 + 250 = **675 kg** and accepted **11,575 kg** (7,675 + 2,400 + 1,500 + 0) |
| TC-S13-11 | U | 5 | `saveDeductions` | Status `DEDUCTED` |

---

## S-14 · Rate fixation and submission for approval

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S14-01 | U | 1 | `lineAmount(7675, 33.00)` | `253275.00` |
| TC-S14-02 | U | 1 | A rate with 3 decimals (33.125) | Validation error (2 decimals at most) |
| TC-S14-03 | U | 2 | `lastRates('D-01', 'CLEAR', 5)` on the fixture | The 5 most recent approved rates for that dealer and grade, newest first, each with a date |
| TC-S14-04 | U | 2 | `lastRates` for a dealer with 2 past receipts | 2 entries (no padding) |
| TC-S14-05 | U | 2 | `todayAverageRate('CLEAR')` with today's approved receipts at 31.00 (5,000 kg) and 33.00 (15,000 kg) | `32.50` (**weighted by kg**) |
| TC-S14-06 | U | 2 | `todayAverageRate` when there are no receipts today | Falls back to the last available day's average and returns `{ rate, asOf }` |
| TC-S14-07 | U | 3 | `isRateAboveThreshold(33.60, avg 32.00, 5%)` | `false` (exactly +5% is **not** flagged) |
| TC-S14-08 | U | 3 | `isRateAboveThreshold(33.61, 32.00, 5%)` | `true` |
| TC-S14-09 | C | 3 | Enter 34.00 for Clear | The row is highlighted amber. The remark field is required. Submit is blocked until it has a remark |
| TC-S14-10 | U | 3 | Plant setting threshold changed to 10% | 34.00 vs 32.00 (+6.25%) is no longer flagged |
| TC-S14-11 | C | 4 | Rates are filled in | The total value and an indicative GST line (item `gstRate`) are shown. The GST line is labelled "indicative" |
| TC-S14-12 | U | 5 | `submitRates(receiptId, rates)` | Status `RATE_PENDING_APPROVAL`. One approval item of type `SCRAP_RATE` is created, referencing the receipt |
| TC-S14-13 | U | 5 | `submitRates` with any grade that has accepted kg > 0 but no rate | Validation error |
| TC-S14-14 | U | 5 | `submitRates` when the receipt already has a pending approval | Throws `AlreadyPendingError` (no duplicate approvals) |
| TC-S14-15 | U | 6 | Fixture check: past receipts cover ≥ 55 of the last 60 days for Clear | `true` |

---

## S-15 · Plant head approves → post-facto PO + GRN + stock

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S15-01 | C | 1 | Open a `SCRAP_RATE` approval in the inbox | Shows the dealer, vehicle, each grade's accepted kg and proposed rate, the average of the last 5, the deviation % (amber above threshold) and the total value |
| TC-S15-02 | U | 2 | `approveScrapRate(approvalId)` | Creates a PO `PLX/PO/26-27/0001` with `postFacto: true` and a GRN `PLX/GRN/26-27/0001`, each linked to the receipt. Status `APPROVED` |
| TC-S15-03 | U | 2 | After approval: `getStock({ zone: BALE_YARD })` per grade | Increases by exactly the accepted kg per grade (Clear +7,675, Green +2,400, Mixed +1,500). **No movement for grades with 0 kg** (Rejects) |
| TC-S15-04 | U | 2 | Stock movements created | `refType: 'GRN'`, `refId` = the GRN id, one per grade |
| TC-S15-05 | U | 2 | The approval is atomic: make `postStockMovement` throw on the 2nd grade | No PO, GRN or movements remain. The status stays `RATE_PENDING_APPROVAL` (rolled back) |
| TC-S15-06 | U | 3 | `approveScrapRate` with modified rates (Clear 33.00 → 32.50) | PO and GRN use 32.50. `approval.originalValues` stores 33.00 and `finalValues` stores 32.50 |
| TC-S15-07 | U | 4 | `rejectScrapRate(approvalId, '')` | Throws (a reason is required) |
| TC-S15-08 | U | 4 | `rejectScrapRate(approvalId, 'Too high')` | Status `REJECTED`. No PO or GRN. The approval is closed with the reason |
| TC-S15-09 | U | 4 | After a reject, `submitRates` again | Allowed. A **new** approval item is created and the old one stays closed |
| TC-S15-10 | C | 5 | Receipt detail after approval | Links "PO PLX/PO/…" and "GRN PLX/GRN/…" open read-only print-style views showing the "Post-facto" badge |
| TC-S15-11 | C | 6 | The bell count before / after approval | 1 → 0 |
| TC-S15-12 | U | — | A non-PH role calls `approveScrapRate` | Throws `ForbiddenError` |
| TC-S15-13 | E | 1–6 | Full flow: truck IN → gross → unload → tare → sort → deduct → rate → approve | The GRN exists and the Bale Yard stock shows the new kg after a reload |

---

## S-16 · Purchase bill / self-invoice

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S16-01 | C | 1 | An `APPROVED` receipt | The "Create Bill" button is visible. On a `DEDUCTED` receipt it isn't |
| TC-S16-02 | U | 2 | `gstSplit(100000, 18%, supplierState '05', ourState '05')` | `{ cgst: 9000, sgst: 9000, igst: 0 }` |
| TC-S16-03 | U | 2 | `gstSplit(100000, 18%, '09', '05')` | `{ cgst: 0, sgst: 0, igst: 18000 }` |
| TC-S16-04 | U | 2 | `gstSplit(1001, 5%, same state)`: total tax 50.05 | CGST **25.03**, SGST **25.02**. **The rule:** total tax is rounded to 2 decimals (half up), CGST = half of it rounded half up, and SGST = total − CGST, so the two halves always add up to the total |
| TC-S16-05 | C | 2 | Registered dealer D-02: the bill form | Invoice no. and date are required. The amount is pre-filled from the GRN |
| TC-S16-06 | C | 2 | Change the bill amount to differ from the GRN by ₹500 | Warning "Differs from GRN by ₹500.00". Saving is still allowed, with the flag kept |
| TC-S16-07 | U | 3 | Unregistered dealer D-01: `createBill` | Generates a self-invoice `PLX/SIV/26-27/0001` with `rcm: true` and the note "Treatment to be confirmed by CA" |
| TC-S16-08 | C | 3 | The bill view for D-01 | Shows the "RCM applicable" badge |
| TC-S16-09 | U | 4 | `createBill` | Status `BILLED`. The bill is linked to the receipt and the GRN |
| TC-S16-10 | U | 4 | `createBill` twice for the same receipt | The second call throws `AlreadyBilledError` |
| TC-S16-11 | C | 5 | Print preview | Shows the plant letterhead (name, address, GSTIN from theme config), the bill no., the lines and the GST breakup |

---

## S-17 · Dealer payments

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S17-01 | U | 1 | A new bill dated 23-Dec with the plant setting `paymentDays = 1` | `dueDate = 24-Dec-2026`, status `PENDING` |
| TC-S17-02 | U | 2 | Bill ₹2,53,275. Record payment ₹1,00,000 by UPI | Status `PART_PAID`, balance ₹1,53,275 |
| TC-S17-03 | U | 2 | Then record ₹1,53,275 | Status `PAID`. The receipt status becomes `PAID` |
| TC-S17-04 | U | 2 | Record a payment above the balance | Throws `OverpaymentError` |
| TC-S17-05 | U | 2 | Payment mode other than Cash, UPI, NEFT or Cheque | Validation error. Cash needs no reference. The other modes require one |
| TC-S17-06 | U | 3 | `duesBucket(dueDate)` with today 23-Dec: due 23-Dec / 22-Dec / 24-Dec | `DUE_TODAY` / `OVERDUE` / `UPCOMING` |
| TC-S17-07 | C | 3 | The Dues tab with fixture bills in each bucket | Red "Due today" and dark-red "Overdue" badges. Counts match |

---

## S-18 · Scrap receipts list

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S18-01 | C | 1 | The list with the fixture | Columns: Receipt no., Date, Vehicle, Dealer, Net kg, Accepted kg, Value, Status, Age |
| TC-S18-02 | C | 1 | A receipt in `AT_GATE` | Net, Accepted and Value show "—" |
| TC-S18-03 | C | 2 | Quick-filter chips | One per status, each with a count equal to the receipts in that status. Clicking "Rate Pending" shows only those |
| TC-S18-04 | C | 2 | Search "UK06" / dealer filter D-01 / a date range | Each filters correctly. The filters combine with AND |
| TC-S18-05 | C | 3 | Click a `SORTED` row | Opens the receipt detail with the Stepper on "Deductions" |
| TC-S18-06 | U | 4 | `isStuck(receipt, now)`: same status for 4 h 01 min / 3 h 59 min | `true` / `false` |
| TC-S18-07 | C | 4 | A stuck row | Shows the amber clock icon with a tooltip "In <status> for 4 h 1 min" |
| TC-S18-08 | C | 5 | Export CSV after filtering | The CSV holds only the filtered rows |

---

## S-19 · Dealer master + rate history

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S19-01 | C | 1 | The dealer list | Shows name, town, mobile, a Registered/Unregistered badge, GSTIN ("—" if unregistered), trucks in 90 days and total kg |
| TC-S19-02 | U | 1 | `dealerStats('D-01', today)` | Counts only receipts within the last 90 days. A receipt from 91 days ago is excluded |
| TC-S19-03 | U | 2 | `isValidGSTIN('05AABCS1234F1Z5')` | `true` |
| TC-S19-04 | U | 2 | `isValidGSTIN` on `05AABCS1234F1Z` (14 chars), `5AABCS1234F1Z55`, lowercase input | `false`, `false`, and `true` after normalising to uppercase |
| TC-S19-05 | U | 2 | `stateFromGSTIN('05AABCS1234F1Z5')` / `'09…'` | `{ code: '05', name: 'Uttarakhand' }` / `'Uttar Pradesh'` |
| TC-S19-06 | C | 2 | Unregistered toggle on, GSTIN empty | Saves fine. Registered toggle on with an empty or invalid GSTIN: blocked with an error |
| TC-S19-07 | C | 3 | Dealer detail tabs | Profile, Receipts, Rate history, Dues |
| TC-S19-08 | C | 3 | The rate history tab | The chart renders one series per grade the dealer has supplied. Data points equal the approved receipts |
| TC-S19-09 | U | 4 | Fixture | 15 dealers. Unregistered share between 50% and 70%. All in the 5 listed towns |
| TC-S19-10 | U | 5 | A dealer created through the S-10 quick-add | Present in `api.parties.list({ type: 'supplier' })` |
