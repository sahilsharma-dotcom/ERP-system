# Pashupati ERP: Frontend Prototype Scope

**Client:** Pashupati Group (pashupatigrp.com), Kashipur, Uttarakhand
**Document purpose:** This document records the agreed scope of the clickable frontend prototype that will be demoed to the client.
**Status:** Agreed on 2026-12-23. Open questions are listed in Section 14.

---

## 1. Goal

The goal is a clickable web prototype that runs on dummy data and lets plant heads walk through their daily operations end to end:

> Scrap truck arrives → weighed → sorted → rate fixed → PO + GRN → washed into flakes → spun into fibre → stored → sold → dispatched with gate pass → invoiced.

The packaging plant has a matching flow:

> Granules in → tape → fabric → printed bags against a customer order → dispatched → invoiced.

The prototype has no backend. It should still be built cleanly enough that the screens and components carry over into the real product.

---

## 2. Client Context

| Item | Detail |
|---|---|
| Group | 7 companies, 6 manufacturing units, about 3 lakh TPA processing capacity |
| Business | Plastic recycling (rPET, rPSF fibre, rPolyolefin) and woven packaging (PP/HDPE bags, fabric, FIBC) |
| Locations | Kashipur (Uttarakhand), Hyderabad (Telangana), Jaipur (Rajasthan) |
| Customers | Cement, fertiliser, sugar, FMCG, textile and oil companies (for example Asian Paints, IFFCO, Bajaj Sugar, Reliance, PepsiCo, Yara) |
| Certifications | GRS, ISO 9001/14001/45001/22000, BIS (IS 14887, IS 17263), OEKO-TEX, ISCC PLUS and others |

### Plants in scope for the demo

| Plant | Company | Division | Location |
|---|---|---|---|
| **Plant A** | Pashupati Polytex Pvt. Ltd. | Recycling (PET bottles → flakes → rPSF fibre / chips) | Kashipur |
| **Plant B** | Pashupati Laminators Pvt. Ltd. | Packaging (PP/HDPE woven fabric and bags) | Kashipur |

Each plant has its own login and its own data. The prototype has **no group-level consolidation view**.

---

## 3. Key Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Industry type | Process manufacturing: recycling and packaging |
| 2 | Production model | Recycling: **make-to-stock**. Plain fabric: make-to-stock. **Printed bags: make-to-order** |
| 3 | Tax regime | India GST |
| 4 | Prototype form | Clickable web app with dummy data |
| 5 | Scope | 2 plants (Polytex and Laminators), separate logins, no group view |
| 6 | Primary audience | **Plant heads / operations** |
| 7 | Scrap sourcing | Aggregators / kabadiwalas, many of them small and unregistered |
| 8 | **Scrap PO timing** | **The PO is created AFTER the scrap arrives.** The dealer doesn't know the value until it is weighed, sorted and rated |
| 9 | Inter-company transfers | Rare. Treated as a normal sale and purchase |
| 10 | Outside job work | None. All processing is in-house |
| 11 | Scrap and offcuts | Both: reusable waste goes back into process, the rest is sold as scrap |
| 12 | Production entry | **Per shift (A/B/C), per machine** |
| 13 | QC | Simple **pass / fail / hold** with remarks |
| 14 | Gate passes | Inward, outward, returnable, scrap / non-returnable |
| 15 | Warehouse | **Zones per plant**, no bin or rack tracking |
| 16 | Sales flow | Quote → sales order → dispatch → invoice |
| 17 | Approvals | Purchase rate, sales discount, gate pass |
| 18 | Devices | Desktop, plus mobile and tablet views for gate and shift screens |
| 19 | Language | English only |
| 20 | Branding | Client's name and logo |
| 21 | Timeline | No rush. Build it properly so the code can be reused |

---

## 4. Out of Scope for the Prototype

- Real backend, database, authentication
- Group / multi-company consolidated dashboard
- Live GST e-invoice (IRN) and e-way bill API integration. Fields may appear as mocked values only
- Export invoicing (USD, LUT, packing lists)
- Customer credit limits and receivables ageing
- Hindi / multi-language
- Bin and rack locations, barcode scanning
- Job work (outward processing)
- Inter-company transfer documents
- Lab-grade QC parameters (IV, denier, tenacity, GSM tests)
- HR, payroll, maintenance and full accounting (GL, P&L, balance sheet)
- EPR credits and GRS traceability reports (possible future add-ons, see Section 13)

---

## 5. Users and Roles

The demo includes a **role switcher** in the top bar so one presenter can show each user's view.

| Role | Device | Main screens |
|---|---|---|
| **Plant Head** | Desktop | Dashboard, approvals inbox, all reports |
| **Gate Security** | Mobile / tablet | Gate entry, gate exit, gate pass verification |
| **Weighbridge Operator** | Desktop / tablet | Weighment (gross / tare) |
| **Purchase Officer** | Desktop | Scrap receipt and sorting, rate fixation, PO / GRN, supplier master |
| **Shift Supervisor** | Mobile / tablet | Shift production log, downtime entry |
| **QC Inspector** | Tablet | Pass / fail / hold on lots |
| **Store / Warehouse Keeper** | Desktop / tablet | Stock by zone, material issue, transfers between zones |
| **Sales / Dispatch** | Desktop | Quotes, sales orders, dispatch planning, invoices |

---

## 6. End-to-End Flows

### 6.1 Scrap Procurement (Plant A, recycling). This is the most important flow.

Because the PO comes after the material arrives, procurement **starts at the gate**, not with a PO.

```
1. GATE ENTRY (Inward)            Security logs vehicle no., driver, supplier/dealer,
                                  approx. material type. Photo of load (mock).
        ↓
2. WEIGHMENT – GROSS              Weighbridge records loaded truck weight.
        ↓
3. UNLOADING → BALE YARD          Material is unloaded into the bale yard.
        ↓
4. WEIGHMENT – TARE               Empty truck weighed → NET WEIGHT auto-calculated.
        ↓
5. SORTING / GRADING              Net weight is split by grade:
                                    Clear PET, Green PET, Brown PET, Mixed, Rejects
        ↓
6. DEDUCTIONS                     Per grade or overall: moisture %, labels/caps %,
                                  dirt/foreign material %, or fixed kg deductions.
                                  → ACCEPTED WEIGHT per grade
        ↓
7. RATE FIXATION                  Purchase officer enters ₹/kg per grade
                                  (system shows last 5 rates for this dealer + today's
                                  average rate as reference).
        ↓
8. APPROVAL (Plant Head)          Approve / reject / modify the rate and deductions.
                                  Rate above threshold → flagged in red.
        ↓
9. PO + GRN AUTO-GENERATED        Once approved, the system creates the PO (post-facto)
                                  and the GRN together. Stock enters the BALE YARD zone.
        ↓
10. PURCHASE BILL                 Registered dealer → enter their invoice.
                                  Unregistered dealer → system generates a
                                  self-invoice / purchase voucher with an RCM flag
                                  (exact GST treatment to be confirmed by the client's CA).
        ↓
11. PAYMENT STATUS                Pending / Part-paid / Paid (display only; small
                                  dealers often expect quick payment, shown as
                                  "Due today" badges).
```

**Status chip shown on every scrap receipt:**
`At Gate → Weighed → Unloaded → Sorted → Rate Pending → Approved → GRN Done → Billed → Paid`

**Non-scrap purchases** (PP granules, calcium filler, masterbatch, ink, stitching thread, spares) follow the normal flow:
`Purchase request → PO → Gate entry → Weighment (if bulk) → GRN → QC → Bill`.
The prototype shows this flow mainly for Plant B's raw materials.

### 6.2 Production: Recycling (Plant A)

**Make-to-stock.** Supervisors log production per **shift × machine**.

```
Bale Opening → Sorting / De-labelling → Grinding → Hot Wash → Drying
      → FLAKES (Natural / Green / Brown)
            ├─→ Fibre Spinning → rPSF (Solid Black, Solid White, Hollow, etc.)
            └─→ Extrusion → rPET Chips
```

**Shift log entry** (one screen, mobile-friendly):

| Field | Example |
|---|---|
| Date, Shift | 23-Dec-2026, Shift B |
| Line / Machine | Wash Line 2 |
| Input material and qty | Clear PET bales, 12,400 kg |
| Output material and qty | Natural flakes, 10,250 kg |
| Process waste | Labels/caps 1,100 kg (sellable scrap), sludge/dirt 750 kg (disposal), reusable 300 kg |
| Downtime | 45 min, reason: screen choke |
| Operator / supervisor | Name |
| **Auto yield %** | 82.7% (shown in green, amber or red against target) |

Output goes into a **lot**. The lot gets a QC status and then moves into stock.

### 6.3 Production: Packaging (Plant B)

**Plain fabric is make-to-stock. Printed bags are made to order.**

```
Mixing (PP/HDPE granules + calcium filler + masterbatch)
      → Tape Extrusion Line → TAPE (kg)
      → Circular Looms → WOVEN FABRIC ROLLS (metres / kg, GSM, width)
      → Lamination / Coating (optional, BOPP etc.)
      → Printing (customer artwork, MTO)
      → Cutting & Stitching → BAGS
      → Baling (bales of 500 / 1,000 bags)
```

**Make-to-order link:** a sales order for printed bags (for example a cement bag with the customer's logo, 50 kg, 600×740 mm) creates a **production order**. The production order shows:
- Bag spec: size, GSM, colour, lamination yes/no, print colours, artwork reference
- Required fabric → checks stock of plain fabric → shortfall goes onto the loom plan
- Progress bar per stage: Fabric ✔ → Printing ◐ → Stitching ○ → Baled ○

Shift logs work the same way as in Plant A. Yield = output kg ÷ input kg per stage (tape-line wastage, loom wastage, cutting waste).

### 6.4 Quality Control (both plants)

- A QC entry is made for each **lot** (production output) and each **GRN** (purchased raw material).
- Status: **Pass / Fail / Hold**, plus remarks and inspector name.
- **Hold** lots are blocked from dispatch.
- **Failed** lots go to rework (back into process) or the scrap yard.

### 6.5 Warehouse and Inventory (zones per plant)

| Plant A zones | Plant B zones |
|---|---|
| Bale Yard (raw scrap) | RM Store (granules, filler, masterbatch, ink) |
| WIP Area (flakes in process) | WIP Area (tape, fabric rolls) |
| FG Godown (fibre, chips, flakes for sale) | FG Godown (bags, fabric for sale) |
| Scrap Yard (labels, caps, rejects) | Scrap Yard (cutting waste, rejected bags) |
| Stores (spares, consumables) | Stores (spares, consumables) |

**Inventory features:**
- Stock by item × grade × zone, in kg, bales, rolls or bags with unit conversion (for example 1 bale = 500 bags)
- Stock ledger per item showing every movement and the document that caused it (GRN, issue, production, dispatch)
- Material issue to production (WIP)
- Transfers between zones
- **Low-stock alerts** (for example "Clear PET bales: 2 days of consumption left")
- **Scrap stock** shown separately, with a "Sell scrap" action that opens a scrap sale (see 6.8)
- Reusable waste goes back into WIP

### 6.6 Gate Passes (4 types)

| Type | Trigger | Key fields | Approval |
|---|---|---|---|
| **Inward** | A truck arrives with scrap or raw material | Vehicle, driver, supplier, material, linked weighment | No |
| **Outward** | Sales dispatch | Linked invoice, e-way bill no. (mock), vehicle, driver, seal no. | No (the invoice already covers it) |
| **Returnable** | Moulds, dies, rollers or machine parts out for repair; pallets | Item, qty, party, **expected return date** | **Yes, Plant Head** |
| **Scrap / Non-returnable** | Scrap sale, waste disposal, miscellaneous | Item, weight, party, linked scrap invoice | **Yes, Plant Head** |

**Gate screen (mobile):** a list of expected vehicles for today, a large **"Mark IN" / "Mark OUT"** button, and a quick search by vehicle number. Overdue returnable passes are highlighted in red.

### 6.7 Sales: Quote to Invoice

```
Enquiry/Quote → Sales Order → (MTO: Production Order) → Dispatch Plan
     → Outward Gate Pass + Weighment → GST Invoice
```

- **Quote:** customer, items, qty, rate, validity, and a PDF preview (mock)
- **Sales order:** converted from the quote. A rate below the price list beyond a set limit goes to **discount approval**
- **Order status tracker:** Confirmed → In Production → Ready → Partly Dispatched → Dispatched → Invoiced
- **Dispatch:** pick stock from the FG godown (QC passed only), set vehicle details, weigh, create the gate pass
- **GST invoice:** company GSTIN, customer GSTIN, HSN, taxable value, CGST + SGST or IGST (automatic, based on the place of supply), e-way bill no. field (mocked), print preview with the client's logo

### 6.8 Scrap Sales

The Scrap Yard stock is sold to scrap dealers by weight: weighment, then a scrap invoice, then a scrap gate pass that needs approval. This adds a small revenue line on the dashboard.

---

## 7. Approvals (single inbox for the Plant Head)

| Approval | Raised by | Shows | Actions |
|---|---|---|---|
| **Scrap rate and deductions** | Purchase officer | Dealer, grades, weights, deductions, proposed rate vs. last 5 rates and today's average | Approve / Modify / Reject |
| **Sales discount** | Sales | Customer, item, list price vs. offered price, discount % | Approve / Reject |
| **Gate pass** (returnable, scrap) | Store / dispatch | Item, qty, party, return date | Approve / Reject |

The approvals inbox has a badge count in the top bar and an approval history log.

---

## 8. Plant Head Dashboard (home screen)

The audience is plant heads, so the dashboard leads with **yield and process loss**.

**Top row KPI tiles (today / this shift):**
- Input processed (MT)
- Output produced (MT)
- **Overall yield %** compared with target
- **Process loss %** compared with target
- Scrap generated (MT)

**Main widgets:**
1. **Yield chain view:** stage-by-stage funnel, for example Bales 100 MT → Washed 88 MT → Flakes 83 MT → Fibre 80 MT, with loss at each stage
2. **Yield trend:** last 30 days, per line, with the target line
3. **Line-wise table:** each machine's input, output, yield % and downtime for the current shift, with the worst performers highlighted
4. **Downtime reasons:** top reasons this week
5. **Side panels:** pending approvals, trucks at the gate, low-stock alerts, today's dispatches due

Plant B's dashboard has the same layout with packaging stages: Tape → Looms → Printing → Stitching.

---

## 9. Screen List

### Common
- Login (pick a plant: Polytex / Laminators) → role switcher
- Top bar: plant name and logo, role switcher, approvals badge, notifications, search
- Left sidebar navigation by module

### Masters
- Suppliers / dealers (registered or unregistered flag, GSTIN, rate history)
- Customers
- Items and grades (raw material, WIP, FG, scrap, consumables), with UOM and HSN
- Machines / lines (with target yield per line)
- Warehouse zones
- Price list
- Users and roles (view only in the prototype)

### Procurement
- Scrap receipts list (with status chips)
- Scrap receipt detail: weighment, sorting and grading, deductions, rate fixation (one screen in tabs or a stepper)
- Purchase requests / POs (non-scrap)
- GRN list and detail
- Purchase bills

### Gate
- Gate dashboard (mobile): vehicles in / expected / out
- Gate entry form
- Gate pass list (filter by type) and detail
- Weighbridge screen (gross / tare capture)

### Production
- Production dashboard / line status board
- Shift log entry (mobile)
- Shift log list
- Production orders (MTO, Plant B)
- Lots list

### Quality
- QC pending list
- QC entry (Pass / Fail / Hold)

### Inventory
- Stock summary by zone
- Item stock ledger
- Material issue
- Zone transfer
- Low-stock alerts

### Sales
- Quotes
- Sales orders (with status tracker)
- Dispatch planning
- Invoices (with print preview)
- Scrap sales

### Approvals
- Approvals inbox
- Approval history

### Reports (simple, for the demo)
- Yield report (by line, date and shift)
- Purchase register (with average rate per grade)
- Sales register
- Stock summary
- Downtime report

---

## 10. Dummy Data Plan

Use **real product names** from the client's website so the demo feels like their own system.

### Plant A (Polytex), items
- **Raw material:** PET bottle bales (Clear, Green, Brown, Mixed)
- **WIP / FG:** rPET flakes (Natural, Green, Brown)
- **FG:** rPSF fibre (Solid Black, Solid White/Off-White, Hollow, Hollow Conjugated, Fire Retardant, Antibacterial), rPET chips
- **Scrap:** Labels and caps (PP/HDPE), rejects, sludge
- **Machines:** Bale Opener 1, Sorting Belt 1–2, Grinder 1–3, Hot Wash Line 1–2, Dryer 1–2, Fibre Spinning Line 1–3, Extruder 1

### Plant B (Laminators), items
- **Raw material:** PP granules (raffia grade, for example PPRF02LA), HDPE granules, calcium filler (white), masterbatch (yellow, red, blue), ink, stitching thread, BOPP film
- **WIP:** Tape (kg), woven fabric rolls (12"–90" width, 35–200 GSM; natural, white, yellow)
- **FG:** Cement bag, fertilizer bag, sugar bag, BOPP bag, FIBC / jumbo bag, plain fabric
- **Scrap:** Tape waste, cutting waste, rejected bags
- **Machines:** Tape Line 1–4, Circular Loom 1–40, Lamination Line 1, Printing Machine 1–2, Cutting & Stitching 1–6

### Parties
- **Scrap dealers (about 15):** a mix of registered and unregistered local aggregators with realistic Indian names and towns (Kashipur, Rudrapur, Moradabad, Bareilly, Haldwani)
- **Customers (about 10):** use generic names (for example "Shree Cement Works", "Kisan Fertilisers Ltd") **rather than the client's real customer brands**, to avoid misrepresenting the client's actual customer data
- **Volumes:** realistic for about 175 TPD bottle intake at Polytex; Laminators at about 35,000 TPA

### Sample HSN codes (to be verified with the client)
| Item | HSN (indicative) |
|---|---|
| PET waste / bottle scrap | 3915 |
| rPET chips | 3907 |
| rPSF fibre | 5503 |
| PP woven fabric | 5407 |
| PP/HDPE woven sacks | 6305 |

GST rates in the demo data are **placeholders** until the client's CA confirms them.

---

## 11. Tech Stack (chosen for simplicity)

| Layer | Choice | Why |
|---|---|---|
| Build tool | **Vite** | Fast, zero-config |
| Framework | **React 18 + TypeScript** | Most common choice; types help when the real backend is added |
| UI components | **shadcn/ui + Tailwind CSS** | Polished look quickly; components live in the repo and are easy to customise |
| Tables | **TanStack Table** | Sorting, filtering and pagination for ERP-style lists |
| Charts | **Recharts** | Simple and works well with React |
| Routing | **React Router** | Standard |
| Forms | **React Hook Form + Zod** | Validation, reusable later |
| State / data | **Zustand store + static JSON mock data**, saved in localStorage | Simplest option. Actions in the demo (approve, create GRN) persist across page reloads. A "Reset demo data" button restores the starting state |
| Icons | **Lucide** | Ships with shadcn |

**Data-access rule:** every screen reads and writes through a small `api/` layer (for example `api.scrapReceipts.list()`). Today that layer talks to the Zustand store. Later it can be switched to a real REST backend without touching the screens.

### Suggested folder structure
```
src/
  api/            # mock data-access layer (swap for real API later)
  data/           # seed JSON per plant
  store/          # Zustand stores
  components/     # shared UI (StatusChip, KpiTile, DataTable, Stepper...)
  modules/
    dashboard/
    procurement/
    gate/
    production/
    quality/
    inventory/
    sales/
    approvals/
    masters/
    reports/
  layouts/        # AppShell (sidebar + topbar), MobileShell
  lib/            # GST calc, yield calc, unit conversion, formatters (₹, MT, kg)
```

### Responsive behaviour
- Desktop: sidebar layout
- Mobile and tablet (gate, shift log, QC screens): a simplified shell with large touch targets, bottom navigation and minimal fields

### Branding
- Client logo and colour palette (**to be supplied**, see open questions)
- Indian number formatting (₹ 12,34,567.00), dates as DD-MMM-YYYY, weights in kg / MT

---

## 12. Demo Script (about 15 minutes)

1. **Login as Plant Head, Polytex** → dashboard: yield 82.4% vs. 85% target, Wash Line 2 underperforming
2. **Switch to Gate Security (mobile view)** → a scrap truck from "Gupta Traders, Rudrapur" arrives → Mark IN
3. **Weighbridge** → gross 18,450 kg, tare 6,200 kg → net 12,250 kg
4. **Purchase Officer** → sorting into Clear 8,100 / Green 2,400 / Mixed 1,500 / Rejects 250 → deductions (moisture 3%) → rates entered, with last-5-rates reference shown
5. **Plant Head** → approvals inbox → approves the rate → **PO + GRN created automatically** → stock appears in the Bale Yard
6. **Shift Supervisor (mobile)** → logs Shift B on Wash Line 2 → yield auto-calculated → dashboard updates
7. **QC** → passes the flake lot → stock moves to WIP / FG
8. **Switch plant to Laminators** → a sales order for printed cement bags → production order with stage progress
9. **Dispatch** → pick FG → outward gate pass → GST invoice preview with the client logo
10. **Scrap sale** → labels and caps sold from the Scrap Yard → scrap gate pass approval
11. Close on the **dashboard** to show the numbers that changed

---

## 13. Future Phases (to pitch, not to build now)

These are good talking points that show we understand their business:
- **Group consolidation dashboard** across all 7 companies
- **EPR credits** tracking (the site claims 1,00,000+ MT facilitated)
- **GRS / ISCC traceability:** bale → lot → fibre → customer invoice (mass balance)
- Live **e-invoice (IRN) and e-way bill** integration
- **Export invoicing** (they sell to 25+ countries)
- **Customer credit limits and receivables ageing**
- **Inter-company transfers** (flakes to the chips unit, masterbatch from Shree Ram Polymers)
- Lab QC with parameters (IV, denier, tenacity, GSM, tensile) and certificate of analysis on the invoice
- Weighbridge hardware integration, barcode / RFID on bales and lots
- Maintenance (preventive schedules, breakdown tickets)
- Hindi UI for shop-floor users
- Mobile app for scrap dealers (truck booking, rate visibility, payment status)

---

## 14. Open Questions (to confirm with the client)

1. **Logo and brand colours:** need the logo file (SVG/PNG) and the hex colours
2. **Scrap grading:** are Clear / Green / Brown / Mixed / Rejects the right buckets? Any others (for example oil bottles, colored, PVC contamination)?
3. **Deduction rules:** are deductions a % of weight, fixed kg, or both? Who decides them, the purchase officer or QC?
4. **Rate fixation:** daily rate board, or negotiated per truck? Is there a rate above which approval is mandatory?
5. **Unregistered dealer GST treatment:** self-invoice, RCM, or another method? (Confirm with the client's CA)
6. **Shift timings:** 3 × 8 h (A/B/C) or 2 × 12 h?
7. **Target yields per line:** real benchmarks for realistic dummy data
8. **Bag bale size:** 500 or 1,000 bags per bale, or does it vary by product?
9. **Discount approval threshold:** what % below the price list needs approval?
10. **Weighbridge:** in-house at each plant, or third-party?
11. **Existing software:** Tally / SAP / other? This affects what we pitch as integration
