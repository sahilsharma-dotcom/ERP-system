# Test Cases: E7 Sales, Quote to Invoice

Conventions: [README.md](README.md) · Default fixture: `sales` · Default plant: PLX (PLM for MTO cases)

Our state: Uttarakhand (`05`). C-01 Himalaya Cement Works: Uttarakhand (intra-state). C-02 Kisan Fertilisers Ltd: Uttar Pradesh `09` (inter-state).

---

## S-70 · Customers + price list

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S70-01 | C | 1 | Create a customer with GSTIN `09AAACK1234L1Z2` | The state is derived as "Uttar Pradesh" and shown read-only |
| TC-S70-02 | C | 1 | An invalid GSTIN | Blocked with an error (reuses `isValidGSTIN` from S-19) |
| TC-S70-03 | C | 1 | "Shipping same as billing" ticked | The shipping address is copied. Unticking it makes the fields editable |
| TC-S70-04 | U | 2 | `priceFor(item, grade, date)` with list rates of ₹95 from 01-Dec and ₹98 from 20-Dec | 15-Dec gives 95. 23-Dec gives 98 |
| TC-S70-05 | U | 2 | `priceFor` with no rate effective yet | `null`. The UI asks for a manual rate |
| TC-S70-06 | U | 3 | Fixture | 10 customers per plant across at least 2 states, with at least one intra-state and one inter-state |
| TC-S70-07 | U | 3 | **Brand guard:** fixture customer names | None match the client's real customer list (Asian Paints, IFFCO, Reliance, PepsiCo, …). Checked against a denylist in the test |

---

## S-71 · Quotes

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S71-01 | C | 1 | Add a line for rPSF Solid Black | The rate is pre-filled from the price list and can be edited |
| TC-S71-02 | U | 1 | A line: qty 5,000 kg, rate 98.00, discount 2% | Amount = 5000 × 96.04 = ₹4,80,200.00 |
| TC-S71-03 | U | 1 | GST on a quote for C-01 / C-02 | CGST+SGST / IGST (`gstSplit`) |
| TC-S71-04 | U | 2 | Status: create → Draft. `markSent` → Sent. `markAccepted` → Accepted | Transitions are allowed. Accepted → Draft is not |
| TC-S71-05 | U | 2 | `quoteStatus` once the validity date has passed and the quote is not accepted | `EXPIRED` (derived at read time) |
| TC-S71-06 | C | 3 | Print preview | Letterhead, quote no. `PLX/QT/26-27/0001`, validity date, lines, GST and terms |
| TC-S71-07 | C | 4 | On PLM, a line for an MTO bag item | The bag spec sub-form (size, GSM, colour, lamination, print colours, artwork ref) appears and is required. For MTS items it is hidden |

---

## S-72 · Sales order + discount approval

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S72-01 | U | 1 | `convertQuoteToSO(acceptedQuote)` | An SO with the same lines and bag specs. The quote is linked |
| TC-S72-02 | U | 1 | Convert a quote that isn't Accepted | Throws |
| TC-S72-03 | U | 1 | Create a direct SO with no quote | Allowed |
| TC-S72-04 | U | 2 | `needsDiscountApproval(list 100.00, offered 97.00, threshold 3%)` | `false` (exactly 3% is allowed) |
| TC-S72-05 | U | 2 | `needsDiscountApproval(100.00, 96.99, 3%)` | `true` |
| TC-S72-06 | U | 2 | Save an SO where one line needs approval | Status `PENDING_APPROVAL`. **One** approval item of type `SALES_DISCOUNT` showing list vs offered price and discount % per offending line |
| TC-S72-07 | U | 2 | An SO with no line needing approval | Status `CONFIRMED` straight away. No approval item |
| TC-S72-08 | U | 3 | PH approves | SO `CONFIRMED` |
| TC-S72-09 | U | 3 | PH rejects with the reason "Margin too low" | SO `DRAFT`. The reason is shown on the SO |
| TC-S72-10 | U | 4 | A confirmed SO with an MTO line (on PLM) | `production.createFromSO` is called (spy). If S-63 isn't registered, nothing fails |
| TC-S72-11 | U | 2 | Plant setting threshold 5% | 96.00 (4% off) no longer needs approval |

---

## S-73 · SO status tracker

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S73-01 | U | 3 | `deriveSOStatus` for: pending approval / confirmed with nothing started / a PRO in progress / all lines ready / 40% dispatched / 100% dispatched / 100% invoiced | `PENDING_APPROVAL`, `CONFIRMED`, `IN_PRODUCTION`, `READY`, `PARTLY_DISPATCHED`, `DISPATCHED`, `INVOICED` |
| TC-S73-02 | U | 3 | An MTS SO with stock available | Goes from `CONFIRMED` straight to `READY` (no production) |
| TC-S73-03 | C | 2 | SO detail | A horizontal timeline with the current step highlighted, plus a per-line table of ordered / produced / dispatched / pending |
| TC-S73-04 | C | 1 | The SO list | Status chips with filter counts |

---

## S-74 · Dispatch + outward gate pass

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S74-01 | C | 1 | Dispatch plan | Lists `CONFIRMED`, `READY` and `PARTLY_DISPATCHED` SOs with pending qty and due date. Due today is highlighted. `PENDING_APPROVAL` SOs are not listed |
| TC-S74-02 | U | 2 | `pickableLots(item)` with lots: QC passed, QC pending, on hold, failed, and reserved for another SO | Only the **QC-passed, not held, not reserved for another SO** lots |
| TC-S74-03 | U | 2 | `suggestFIFO(lots, 12000)` with lots of 5,000 (01-Dec), 8,000 (05-Dec), 4,000 (10-Dec) | 5,000 from the 01-Dec lot + 7,000 from the 05-Dec lot |
| TC-S74-04 | U | 2 | Pick more than the SO line's pending qty | Validation error |
| TC-S74-05 | U | 3 | `weightMismatch(picked 20000, net 20200)` / `(20000, 20201)` | No warning (1.00%) / warning (1.005%) |
| TC-S74-06 | C | 3 | A mismatch warning | Shown. Saving is still allowed after confirming |
| TC-S74-07 | U | 4 | `createDispatch` | A dispatch note `PLX/DN/26-27/0001` and an **outward gate pass** `PLX/GPO/26-27/0001`. FG Godown stock goes down by each picked lot's qty |
| TC-S74-08 | U | 4 | A lot is put on HOLD between picking and saving | `LotBlockedError`. Nothing is posted |
| TC-S74-09 | U | 5 | Dispatch 40% of the SO | SO `PARTLY_DISPATCHED`. Pending qty updates. Then the rest gives `DISPATCHED` |
| TC-S74-10 | U | — | Vehicle no. validation | Reuses `isValidVehicleNo` |
| TC-S74-11 | E | 1–5 | Plan → pick → weigh → save | The gate dashboard (S-80) shows the truck as expected or inside with a GPO badge |

---

## S-75 · GST invoice

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S75-01 | U | 1 | An invoice from a dispatch to C-01: 5,000 kg × ₹98.00, 18% GST | Taxable ₹4,90,000.00 · CGST ₹44,100.00 · SGST ₹44,100.00 · IGST 0 · Total ₹5,78,200.00 |
| TC-S75-02 | U | 1 | The same for C-02 | IGST ₹88,200.00. CGST and SGST 0 |
| TC-S75-03 | U | 1 | The place of supply comes from the **shipping** address state, not billing (C-01 billed in UK, shipped to UP) | IGST |
| TC-S75-04 | U | 1 | `roundOff(1456.78)` / `(1456.50)` / `(1456.49)` | `{ total: 1457, roundOff: +0.22 }` / `{ 1457, +0.50 }` / `{ 1456, −0.49 }` |
| TC-S75-05 | U | 1 | `amountInWords(1457)` | `"Rupees One Thousand Four Hundred Fifty-Seven Only"` |
| TC-S75-06 | U | 1 | `amountInWords(1234567)` / `(10000000)` / `(578200.5)` | `"Rupees Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Only"` / `"Rupees One Crore Only"` / `"Rupees Five Lakh Seventy-Eight Thousand Two Hundred and Fifty Paise Only"` |
| TC-S75-07 | U | 1 | HSN per line | Taken from the item master |
| TC-S75-08 | U | 2 | The mock e-way bill no. | 12 digits, unique per invoice |
| TC-S75-09 | C | 2 | Invoice view | The IRN and QR placeholder are visible with the label "Demo — not filed" |
| TC-S75-10 | C | 3 | A4 print preview | Client logo, both GSTINs, bank details placeholder and signature block. The print CSS hides the app chrome (snapshot test) |
| TC-S75-11 | U | 4 | Invoice links | The invoice references the dispatch, the GPO and the SO. All its SO lines invoiced gives SO `INVOICED` |
| TC-S75-12 | U | 4 | Invoice the same dispatch twice | Throws `AlreadyInvoicedError` |
| TC-S75-13 | C | 5 | Invoice list filtered to C-02 | The footer totals equal the sum of the filtered rows |

---

## S-76 · Scrap sales

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S76-01 | C | 1 | The "Sell scrap" action on the Scrap Yard | Opens a form. The buyer list shows only customers of type `SCRAP_BUYER` |
| TC-S76-02 | U | 1 | Sell 1,100 kg labels/caps at ₹18.00 | Line amount ₹19,800.00 + GST |
| TC-S76-03 | U | 1 | Sell more than the Scrap Yard stock | `InsufficientStockError` |
| TC-S76-04 | U | 2 | `createScrapSale` | A scrap invoice `PLX/SINV/26-27/0001` and a gate pass of type `SCRAP`, status `PENDING_APPROVAL`, with an approval item of type `GATE_PASS` |
| TC-S76-05 | U | 3 | Before approval | **No** stock movement yet. The gate's Mark OUT is disabled ("Awaiting approval") |
| TC-S76-06 | U | 3 | After approval and gate OUT | Scrap Yard −1,100 kg. The gate pass is closed |
| TC-S76-07 | U | 3 | Approval rejected | The scrap invoice is cancelled. No stock movement |
| TC-S76-08 | U | 4 | `api.sales.scrapRevenueMTD()` | Totals the taxable value of scrap invoices whose gate passes are closed in the current month |
