# Test Cases: E10 Reports, E11 Demo Readiness and Milestone Journeys

Conventions: [README.md](README.md)

---

## S-A0 · Yield report

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SA0-01 | U | 1 | `yieldReport(logs, groupBy 'MACHINE')` | One row per machine. Input, output and waste are sums. Yield = Σoutput ÷ Σinput (**weighted**, not an average of the row yields). Gap = yield − target |
| TC-SA0-02 | U | 1 | 2 logs: 10,000 → 8,000 (80%) and 2,000 → 1,900 (95%) | The grouped yield is **82.5%** (9,900 ÷ 12,000), not 87.5% |
| TC-SA0-03 | U | 1 | `groupBy` STAGE / SHIFT / DAY | Correct keys and totals. A grand total row |
| TC-SA0-04 | C | 2 | CSV export / print view | The CSV matches the on-screen grouped rows. The print view hides the app chrome |

## S-A1 · Purchase register

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SA1-01 | U | 1 | Clear PET: 7,675 kg at ₹33.00 and 10,000 kg at ₹31.00 | Weighted average **₹31.87/kg** (563,275 ÷ 17,675) |
| TC-SA1-02 | U | 1 | Registered vs unregistered split | Totals per bucket add up to the grand total |
| TC-SA1-03 | C | 1 | Toggle bill-level / grade-level views | Rows change accordingly |
| TC-SA1-04 | C | 2 | Filter by dealer and date, then export CSV | The CSV holds the filtered rows only |

## S-A2 · Sales register

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SA2-01 | C | 1 | With the S-75 invoices for C-01 and C-02 | The rows show the taxable value, CGST, SGST, IGST and total. The totals row is correct |
| TC-SA2-02 | C | 2 | Type filter: Scrap | Only `/SINV/` invoices. "All" includes both kinds |

## S-A3 · Downtime report

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SA3-01 | U | 1 | `downtimePivot(rows)` | Machine × reason minutes. Row and column totals. Percentage of the grand total |
| TC-SA3-02 | U | 1 | No downtime in the range | An empty pivot. The UI shows `EmptyState` |

---

## S-B0 · Demo-ready seed

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SB0-01 | U | 1 | `loadFixture('demo')`: Wash Line 2's 7-day yield | At least 3 points below its target |
| TC-SB0-02 | U | 1 | Clear PET bales cover | Between 1.7 and 1.9 days |
| TC-SB0-03 | U | 1 | Dealer "Gupta Traders, Rudrapur" | Exists. No truck from it is inside (it is ready to arrive in step 2) |
| TC-SB0-04 | U | 1 | PLM | One `CONFIRMED` SO for printed cement bags with a PRO in `PLANNED` |
| TC-SB0-05 | U | 1 | The PLX Scrap Yard | Labels/caps stock > 0 |
| TC-SB0-06 | U | 1 | Pending approvals | Exactly 2 |
| TC-SB0-07 | U | 2 | Load the seed with the clock frozen at 23-Dec-2026, then at 15-Mar-2027 | In both cases the latest shift log is "yesterday" relative to the clock, and the 30-day history ends yesterday (dates are relative) |
| TC-SB0-08 | U | 3 | Reset demo data, timed | Completes in **< 1,000 ms** (`performance.now`) |
| TC-SB0-09 | U | 3 | Run steps 2–5 of the demo, then Reset | The state deep-equals a fresh `loadFixture('demo')` (ignoring generated ids and timestamps) |
| TC-SB0-10 | E | 1 | **Demo script smoke test:** the full journey **J-ALL** (below) on a fresh reset | Passes |

## S-B1 · Branding + theming

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SB1-01 | U | 1 | `theme.config` | Has `logo`, `primary`, `accent`, and per-plant `{ legalName, address, gstin }` |
| TC-SB1-02 | C | 2 | Login, top bar, PO, invoice and gate pass print previews | Each renders `theme.logo` (same src) and the plant's legal name |
| TC-SB1-03 | C | 1 | Change `primary` in the config | The CSS variable `--primary` on `:root` changes |
| TC-SB1-04 | C | 3 | With no client logo provided | A neutral placeholder renders. No broken image |

## S-B2 · Guided demo mode

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SB2-01 | C | 1 | Open the Demo guide | Lists the 11 script steps |
| TC-SB2-02 | C | 1 | Click step 2 | Role = Gate Security, plant = PLX, route = the gate IN screen |
| TC-SB2-03 | U | 2 | Create a GRN through `api` while step 5 is current | Step 5 is ticked automatically |
| TC-SB2-04 | C | — | Close and reopen the guide | Progress is kept |

## S-B3 · Global search

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-SB3-01 | C | 1 | Press Ctrl+K | The command palette opens with the input focused. Esc closes it |
| TC-SB3-02 | U | 1 | `search('1234')` | Groups: Receipts, Gate Passes, Lots, SOs, Invoices, Parties. Matches on vehicle no., document no. and party name |
| TC-SB3-03 | C | 1 | Select the result "PLX/GRN/26-27/0001" | Navigates to that GRN |
| TC-SB3-04 | U | 1 | Search in PLX | Returns no PLM records |

---

## Milestone Journeys (Playwright, run in CI on every merge to main)

These protect the demo. Each journey starts from **Reset demo data** with the clock at 23-Dec-2026 10:00 (`page.clock`).

### J-M1 · Scrap to Stock (gate for Milestone M1)
| Step | Actor | Action | Check |
|---|---|---|---|
| 1 | PH, PLX | Open the dashboard | The yield tile shows amber or red. Wash Line 2 is at the top of the line table |
| 2 | GS, 375px | Truck IN `UK06AB1234`, Gupta Traders | Listed under Inside |
| 3 | WB | Gross 18,450 → Unloaded → Tare 6,200 | Net 12,250 kg |
| 4 | PO | Sort 8,100 / 2,400 / 1,500 / 250. Moisture 3% on all. Clear rate 33.00, Green 24.00, Mixed 15.00 | Status Rate Pending. The bell = previous + 1 |
| 5 | PH | Approve | A PO (Post-facto) and GRN exist. The Bale Yard has increased by the accepted kg |
| 6 | SS, 768px | Log shift A, Wash Line 2: 12,400 → 10,250 | Yield 82.7% amber. A new lot is QC Pending |
| 7 | QC | Pass the lot | The lot is no longer in the queue |
| 8 | PH | Reload the dashboard | Input and output tiles include the new log |

### J-M2 · Stock to Cash (gate for Milestone M2)
| Step | Actor | Action | Check |
|---|---|---|---|
| 1 | SD | An SO for C-02, rPSF Solid Black, 5,000 kg at list price | `CONFIRMED` |
| 2 | SD | Dispatch: FIFO pick, vehicle, weighment | GPO created. FG stock −5,000 |
| 3 | SD | Invoice | IGST 18%. Amount in words correct. "Demo — not filed" |
| 4 | GS | Mark OUT (enter seal no.) | Vehicle under Exited today. SO `INVOICED` |
| 5 | SD | An SO at 5% below list | `PENDING_APPROVAL`. The PH approves it, giving `CONFIRMED` |

### J-M3 · Two Plants (gate for Milestone M3)
| Step | Actor | Action | Check |
|---|---|---|---|
| 1 | PH | Switch to PLM | PLM dashboard stages |
| 2 | PH | Open the seeded printed cement bag PRO | Progress bar. Fabric material check |
| 3 | SS | Log Printing and Stitching against the PRO until done | PRO `COMPLETED`. SO `READY` |
| 4 | SK, PLX | Sell labels/caps scrap | Gate pass Pending Approval. Gate OUT disabled |
| 5 | PH | Approve. GS marks OUT | The Scrap Yard decreases |

### J-ALL · Full demo script (scope doc §12)
J-M1 → J-M3 steps 1–3 → J-M2 steps 1–4 → J-M3 steps 4–5 → the dashboard shows the changed numbers. **Must pass before every client demo.**

---

## Traceability Summary

| Story | TCs | Story | TCs | Story | TCs |
|---|---|---|---|---|---|
| S-00 | 16 | S-24 | 3 | S-63 | 14 |
| S-01 | 36 | S-25 | 4 | S-64 | 4 |
| S-10 | 16 | S-30 | 13 | S-70 | 7 |
| S-11 | 13 | S-31 | 4 | S-71 | 7 |
| S-12 | 13 | S-40 | 9 | S-72 | 11 |
| S-13 | 11 | S-41 | 4 | S-73 | 4 |
| S-14 | 15 | S-42 | 6 | S-74 | 11 |
| S-15 | 13 | S-43 | 9 | S-75 | 13 |
| S-16 | 11 | S-44 | 3 | S-76 | 8 |
| S-17 | 7 | S-50 | 6 | S-80 | 7 |
| S-18 | 8 | S-51 | 6 | S-81 | 9 |
| S-19 | 10 | S-52 | 3 | S-82 | 8 |
| S-20 | 7 | S-53 | 4 | S-83 | 3 |
| S-21 | 26 | S-54 | 6 | S-90 | 14 |
| S-22 | 6 | S-55 | 2 | S-91 | 3 |
| S-23 | 6 | S-60 | 14 | S-A0–A3 | 4 / 4 / 2 / 2 |
| | | S-61 | 7 | S-B0–B3 | 10 / 4 / 4 / 4 |
| | | S-62 | 7 | Shared | SM 3 · E5 4 · Journeys 4 |
