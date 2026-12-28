# Test Cases: E6 Packaging Plant (Laminators)

Conventions: [README.md](README.md) · Default fixture: `laminators` · Default plant: PLM

> **Formulas to confirm with the client.** The tests below encode the current agreed formulas. If the client gives different ones, update this spec first.
> - Fabric kg = length (m) × width (m) × GSM ÷ 1000
> - Fabric needed per bag (kg) = bag width (m) × bag length (m) × 2 layers × GSM ÷ 1000

---

## S-60 · Laminators plant config + seed

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S60-01 | U | 1 | `stageConfig('PLM')` | In order: Mixing, Tape Extrusion, Circular Looms, Lamination/Coating, Printing, Cutting & Stitching, Baling. Each has non-empty `inputs` and `outputs` item categories |
| TC-S60-02 | U | 1 | Each stage's outputs | Are inputs of the next stage, except Lamination/Coating, which is **optional**: a loom output may feed Printing directly |
| TC-S60-03 | U | 2 | Seed items | Include PPRF02LA, HDPE granules, calcium filler, masterbatch (Yellow, Red, Blue), ink, thread, BOPP film, tape, fabric rolls, cement / fertilizer / sugar / BOPP bags, FIBC and the scrap types |
| TC-S60-04 | U | 2 | Seed machines | Tape Line 1–4 (4), Circular Loom 1–40 (40), Lamination 1 (1), Printing 1–2 (2), Cutting & Stitching 1–6 (6) = **53** |
| TC-S60-05 | U | 2 | Seed zones | RM Store, WIP, FG Godown, Scrap Yard, Stores |
| TC-S60-06 | U | 3 | `fabricKg(1000 m, width 0.6 m, 70 GSM)` | `42.0 kg` |
| TC-S60-07 | U | 3 | `fabricMetres(42 kg, 0.6, 70)` | `1000 m` (the inverse of TC-S60-06) |
| TC-S60-08 | U | 3 | `toBales(10000 bags, 500 per bale)` | `{ bales: 20, loose: 0 }` |
| TC-S60-09 | U | 3 | `toBales(10250, 500)` / `toBales(10250, 1000)` | `{ 20, 250 }` / `{ 10, 250 }` |
| TC-S60-10 | C | 4 | Switch the plant to PLM, then open the dashboard and shift log | The dashboard stages are PLM's. The shift-log machine list is the PLM machines only |
| TC-S60-11 | U | 4 | `docNumber.next('PLM', 'LOT', …)` | `PLM/LOT/26-27/0001` |
| TC-S60-12 | U | 4 | Data isolation: create a PLX scrap receipt, then list in PLM | It is not visible in PLM |
| TC-S60-13 | U | 5 | Fixture | 30 days of PLM shift logs exist for every stage |
| TC-S60-14 | E | 4 | Shift log on PLM for Tape Line 1 (S-21 code, unchanged) | Saves. Stock movements use the PLM zones |

---

## S-61 · Purchase request → PO (non-scrap)

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S61-01 | U | 1 | `createPR({ item PPRF02LA, qty 20000 kg, requiredBy 30-Dec })` | PR `PLM/PR/26-27/0001`, status `OPEN` |
| TC-S61-02 | U | 1 | A PR with qty ≤ 0 or a `requiredBy` date in the past | Validation error |
| TC-S61-03 | U | 1 | `convertPRtoPO(pr, { supplier, rate 98.50, gst 18% })` | PO `PLM/PO/26-27/0001` with lines copied from the PR. Total = 20000 × 98.50 = ₹19,70,000 + GST. The PR status becomes `CONVERTED` |
| TC-S61-04 | U | 1 | Convert the same PR twice | Throws `AlreadyConvertedError` |
| TC-S61-05 | C | 2 | The PO list | The status chips Open / Partly received / Closed |
| TC-S61-06 | C | 3 | PO print preview | Shows the supplier, lines, GST, delivery date and terms |
| TC-S61-07 | U/C | 4 | A normal PO vs a scrap PO from S-15 | `postFacto: false`. **No** "Post-facto" badge on this PO, and the scrap PO keeps its badge |

---

## S-62 · GRN against PO at the gate

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S62-01 | C | 1 | The gate IN form in PLM | Has an "Against PO" mode listing only `OPEN` / `PARTLY_RECEIVED` POs for this plant |
| TC-S62-02 | U | 1 | `truckIn` against a PO | The gate pass is linked to the PO. **No** scrap receipt is created |
| TC-S62-03 | U | 2 | PO qty 10,000 kg. GRN of 10,500 | Allowed (exactly +5%) |
| TC-S62-04 | U | 2 | PO qty 10,000 kg. GRN of 10,501 | Throws `OverReceiptError` |
| TC-S62-05 | U | 2 | A GRN of 6,000 | +6,000 into the RM Store with QC `PENDING`. The PO becomes `PARTLY_RECEIVED` with a balance of 4,000 |
| TC-S62-06 | U | 3 | Then a GRN of 4,000 | The PO is `CLOSED` |
| TC-S62-07 | U | 3 | A GRN against a `CLOSED` PO | Throws `PoClosedError` |

---

## S-63 · MTO production order for printed bags

Standard order: SO for **10,000** "Cement bag 50 kg, printed", 600 × 740 mm, 70 GSM, laminated, 2 print colours, artwork "ART-HCW-01", **500 bags per bale**.

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S63-01 | U | 1 | Confirm an SO with an MTO bag line | A production order `PLM/PRO/26-27/0001` is created, linked to the SO line, status `PLANNED` |
| TC-S63-02 | U | 1 | Confirm an SO with only **MTS** items | No production order is created |
| TC-S63-03 | U | 1 | An SO with 2 MTO lines | 2 production orders, one per line |
| TC-S63-04 | C | 2 | Open the PRO | Shows the size 600×740 mm, 70 GSM, colour, Laminated: Yes, 2 colours, the artwork image placeholder, and qty "10,000 bags = 20 bales" |
| TC-S63-05 | U | 3 | `fabricRequired(10000, 0.6, 0.74, 70)` | `621.6 kg` |
| TC-S63-06 | C | 3 | Plain fabric stock of 400 kg | The material check shows a shortfall of **221.6 kg** in red with "Plan on looms" |
| TC-S63-07 | C | 3 | Plain fabric stock of 700 kg | The material check shows OK (green) |
| TC-S63-08 | C | 4 | Progress bar | Stages Fabric → Lamination → Printing → Stitching → Baled, each "done / required" |
| TC-S63-09 | U | 4 | An order with Laminated: No | The Lamination stage is not shown |
| TC-S63-10 | C | 5 | Shift log for Printing 1 | The optional "Against production order" field lists open PROs. For other stages (for example a Tape Line) the field is hidden |
| TC-S63-11 | U | 5 | Log Printing output of 4,000 bags against the PRO | Printing shows 4,000 / 10,000. The status becomes `IN_PROGRESS` |
| TC-S63-12 | U | 5 | Log printing output above the remaining qty (7,000 when 6,000 remain) | Allowed with a warning flag `overProduced: 1,000` (it doesn't block) |
| TC-S63-13 | U | 6 | Baled qty reaches 10,000 | The PRO is `COMPLETED`. The SO line status is `READY` |
| TC-S63-14 | E | 1–6 | Confirm an SO, then log the Printing and Stitching shifts against the PRO until done | The SO tracker shows Ready |

---

## S-64 · Make-to-stock packaging

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S64-01 | U | 1 | Shift log for Loom 5 with no PRO | Output goes to WIP as free stock (no `reservedFor`) |
| TC-S64-02 | U | 2 | MTO output from S-63 | FG stock carries `reservedFor: soLineId` |
| TC-S64-03 | C | 2 | The FG Godown view | Reserved stock shows a "Reserved: SO no." badge. Free and reserved totals are shown separately |
| TC-S64-04 | U | 2 | Dispatch picking for another customer | Reserved stock is not offered (works with S-74) |
