# Pashupati ERP

Operations ERP for Pashupati Group's two plants in Kashipur: one turns post-consumer PET into fibre and chips, the other turns polypropylene into woven bags. It follows material from the gate to the tax invoice.

## Plants and places

**Plant**:
One of the group's two factories, each with its own stock, documents and GST registration: **Polytex** or **Laminators**.
_Avoid_: Site, unit, factory, company

**Polytex**:
The **Plant** that recycles PET bottle scrap into recycled polyester staple fibre and PET chips. Code PLX.
_Avoid_: Plant A, recycling plant

**Laminators**:
The **Plant** that makes woven polypropylene bags and fabric, mostly to customer order. Code PLM.
_Avoid_: Plant B, packaging plant

**Zone**:
A named storage area inside a **Plant** where stock physically sits, such as the Bale Yard, RM Store, WIP Area, FG Godown, Scrap Yard or Stores.
_Avoid_: Location, warehouse, area, bin

## Material

**Item**:
A kind of material the plant buys, makes or sells, such as PET bales, PET flakes, fibre, tape or cement bags. It has a category: raw material, WIP, finished goods, scrap or consumable.
_Avoid_: Product, SKU, material code

**Grade**:
A quality or variant of an **Item** that changes its price or use, such as Clear, Green or Brown PET.
_Avoid_: Variant, quality, type

**Lot**:
A numbered quantity of one **Item** (and **Grade**) that is received or produced together and passes or fails **QC** as one unit.
_Avoid_: Batch, consignment

**PET bale**:
A compressed block of used PET bottles bought from a **Scrap dealer**, the raw material of **Polytex**.
_Avoid_: Bale (alone, because a **Bag bale** is something else)

**Bag bale**:
A pressed bundle of finished bags, usually 500, ready for **Dispatch** from **Laminators**.
_Avoid_: Bale (alone), bundle, pack

**Stock ledger**:
The record of every movement of stock into, out of or between **Zones**. A stock level is always the sum of its movements.
_Avoid_: Inventory register, stock book

## Gate and procurement

**Gate pass**:
The record of a vehicle or material crossing the plant gate. It is inward, outward, returnable or scrap-sale.
_Avoid_: Entry slip, challan

**Returnable gate pass**:
A **Gate pass** for items that leave the plant temporarily, such as a motor sent for rewinding, and must come back.
_Avoid_: RGP, loan out

**Weigh slip**:
The weighbridge record of a truck's gross weight (loaded) and tare weight (empty). Net weight is the difference.
Every truck weighed at the plant gets one, whatever it was weighed for (its purpose: Scrap inward, RM inward, Sales dispatch, Scrap sale or Empty/Other). It is captured as a first and a second weight; the higher is the gross and the lower the tare, so inward and outward trucks both work. A slip with only the first weight is **Open**. All slips at a plant form the **Weighbridge register**.
A slip can be linked to a **Gate pass** and to one document (Scrap receipt, Dispatch, GRN or Scrap sale); a document has at most one slip. Weighing a **Scrap receipt** creates its slip, which follows the receipt and cannot be relinked; the receipt's gross, tare and net are read from that slip and stored nowhere else. All slips are numbered in one series per plant and financial year, WBS, whether started at the Weighbridge register or by a Scrap receipt.
A new slip links itself to the vehicle's open Gate pass when exactly one matches. An **Unusual tare** alert is raised when a vehicle's tare is off its average over at least 3 past visits by more than the plant's limit (default 2%).
_Avoid_: Weighment, kanta parchi

**Scrap receipt**:
One truckload of scrap bought from a **Scrap dealer**, followed from the gate through weighing, **Sorting**, **Deductions**, rate approval and billing to payment.
_Avoid_: Scrap purchase, inward entry

**Sorting**:
Splitting a **Scrap receipt**'s net weight into **Grades** and rejects before it is priced.
_Avoid_: Segregation, grading

**Deduction**:
Weight taken off a sorted **Grade** for moisture, labels, dirt or a fixed amount. What remains is the accepted weight the dealer is paid for.
_Avoid_: Cut, katauti, shrinkage

**Purchase order**:
An order for raw material or consumables placed with an **RM supplier**.
_Avoid_: PO (in prose), indent

**GRN**:
Goods received note: the record that delivered material was checked in and entered stock in a **Zone**.
_Avoid_: Receipt, inward note, MRN

**Self-invoice**:
A purchase invoice that the **Plant** raises itself for a dealer who is not GST-registered, paying the GST under reverse charge.
_Avoid_: Reverse charge bill, RCM invoice

**Purchase bill**:
The payable for a **Scrap receipt** or **GRN**: either the supplier's own invoice or a **Self-invoice**.
_Avoid_: Vendor bill, purchase invoice

**Payment hold**:
A stop on paying a **Purchase bill** whose billed amount differs from its **GRN** value by more than the plant tolerance (default 1%). Raised automatically when the bill is created; the bill can't be paid until the Plant Head approves the difference. A rejected difference keeps the bill unpayable. A payment hold is an approval.
_Avoid_: Bill block, payment block

**Payment run**:
One go at paying every unpaid **Purchase bill** due by a picked date: the Accountant ticks bills and gets one **Payment voucher** per party drafted. A run above the plant threshold needs the Plant Head's approval, which posts all its vouchers together.
_Avoid_: Payment batch, bulk payment

## Parties

**Scrap dealer**:
A trader who sells PET scrap to **Polytex**, often unregistered for GST.
_Avoid_: Kabadiwala, vendor, supplier (alone)

**RM supplier**:
A company that sells raw material or consumables against a **Purchase order**, such as granules, film or caustic soda.
_Avoid_: Vendor, supplier (alone)

**Customer**:
A business that buys finished goods from a **Plant**.
_Avoid_: Client, buyer, party (alone)

**Scrap buyer**:
A trader who buys the plant's own waste from the Scrap Yard.
_Avoid_: Customer, kabadiwala

## Production

**Stage**:
One step of a **Plant**'s process, such as Hot Wash, Fibre Spinning, Looms or Printing. Each takes set input **Items** and produces a set output **Item**.
_Avoid_: Process, step, department

**Machine**:
A piece of equipment that works at one **Stage**, such as Wash Line 2 or Loom 14. It is running, idle or broken down.
_Avoid_: Line (alone), equipment, asset

**Shift**:
One of three 8-hour work periods (A, B, C) that production is recorded against.
_Avoid_: Turn, batch

**Shift log**:
The record of one **Machine**'s input, output, **Waste** and downtime for one **Shift**.
_Avoid_: Production entry, DPR

**Waste**:
Material lost from a **Stage**: sellable (goes to the Scrap Yard), reusable (goes back into the process) or disposal (written off).
_Avoid_: Scrap (alone, because scrap is also what we buy), loss

**Yield**:
Output as a percentage of input, for a **Machine**, **Stage** or whole **Plant**. Each **Machine** has a target yield.
_Avoid_: Efficiency, recovery

**Process loss**:
Input that is neither output nor recorded **Waste**: material that has disappeared.
_Avoid_: Wastage, shrinkage, unaccounted (alone)

**Production order**:
A **Laminators** instruction to make a quantity of bags for a **Sales order**. Its progress is tracked through fabric, lamination, printing, stitching and baling.
_Avoid_: Job card, work order

**Material issue**:
Consumables or spares handed from Stores to a **Machine**.
_Avoid_: Requisition, store issue

**Zone transfer**:
A manual move of stock from one **Zone** to another within a **Plant**.
_Avoid_: Stock transfer, shifting

## Quality

**QC**:
The check that decides whether a **Lot** may be used or sold: pass, fail or hold. A held or pending **Lot** is blocked.
_Avoid_: Inspection, testing, quality check

**Raw material QC**:
**QC** on material bought against a **Purchase order**, done before its **GRN** stock can be used.
_Avoid_: Incoming inspection, IQC

**Rework**:
A failed **Lot** sent back to be reprocessed instead of being scrapped.
_Avoid_: Reprocess, recycle

## Sales and dispatch

**Quote**:
Prices offered to a **Customer** before they order.
_Avoid_: Quotation (in UI), estimate, proforma

**Sales order**:
A **Customer**'s confirmed order for finished goods.
_Avoid_: SO (in prose), booking

**Dispatch**:
Finished goods picked from the FG Godown, loaded and sent to a **Customer** against a **Sales order**.
_Avoid_: Delivery, shipment

**Weight hold**:
A stop on a **Dispatch**'s **Gate pass** when its **Weigh slip** net weight differs from the invoiced weight by more than the plant tolerance (default 0.5%). The truck cannot be marked OUT until the Plant Head releases the hold with a reason, or sends the Dispatch back for reloading and a new weighing. A weight hold is an approval.
_Avoid_: Weight block, short-load flag

**Tax invoice**:
The GST invoice for a **Dispatch**.
_Avoid_: Bill, sales bill

**E-way bill**:
The government transport permit that goods above the threshold value need for a **Dispatch**.
_Avoid_: Way bill, transit pass

**Scrap sale**:
Selling Scrap Yard waste to a **Scrap buyer**, with its own invoice and **Gate pass**.
_Avoid_: Scrap dispatch, waste sale

## Accounts

**Account**:
A ledger that money is booked to, grouped under an **Account head**, such as Cash, CGST Input, Purchases or Hotel Boarding & Lodging. Each **Plant** keeps its own.
_Avoid_: Ledger head, GL code

**Account head**:
One of the eight groups the chart of accounts is arranged under: Expenses, Income, Assets, Liabilities, Bank & Cash, Duties & Taxes, Sundry Debtors, Sundry Creditors.
_Avoid_: Group, category, account type

**Party account**:
The **Account** every Party has automatically: suppliers under Sundry Creditors, customers and **Scrap buyers** under Sundry Debtors. It is never copied; it follows the Party master.
_Avoid_: Party ledger (as something kept separately)

**Voucher**:
A numbered accounting entry for one event, such as a **Journal voucher**, Direct expense, Payment, Receipt, Debit note or Credit note. It moves Open → Pending approval → Posted → Cancelled; only a Posted voucher has **Postings**.
_Avoid_: Entry, transaction

**Journal voucher**:
A **Voucher** with any number of debit and credit lines that must balance, used for provisions, transfers and corrections. Code JV.
_Avoid_: Journal entry, adjustment

**Debit note**:
A **Voucher** raised against a posted vendor document (usually a **Direct expense**) that reduces what we owe the party, for a short supply, a rate difference or a night billed twice. It debits the **Party account** and credits the expense. Code DBN.
_Avoid_: DN (that code is the Dispatch note), purchase return

**Credit note**:
The mirror of a **Debit note**: a **Voucher** that increases what we owe a vendor party, or reduces what a customer owes us. Code CRN.
_Avoid_: CN, sales return

**Direct expense**:
A **Voucher** booking a vendor bill that isn't a stock purchase (hotel, freight, repairs): Bill From party, Debit A/c (the expense), Credit A/c (the party by default) and item lines with RCM Y/N and Input Y/N. Code DE. A party's Bill No can be booked once per financial year.
_Avoid_: Expense entry, petty bill

**Expense approval threshold**:
A plant setting (default ₹25,000). A **Direct expense** whose net amount is above it goes to Pending approval and waits in the Plant Head's approvals inbox as an "Expense voucher" approval. Approving posts it, possibly at a modified rate. Rejecting returns it to Open with the reason. "Exps of Emp" names the employee whose expense it is, and "Aprov by Emp" names the employee who approved it.

**Recurring voucher**:
A **Direct expense** template (rent, electricity, security contract) with a frequency (monthly or quarterly) and a day of month. On each due date the automation sweep drafts it as an Open voucher, once per period, with the Bill No left for the Accountant. It can be paused or ended, and it survives Fresh start.
_Avoid_: Standing order, scheduled voucher

**Posting**:
One debit or credit line in an **Account**, derived from a posted **Voucher** or other document (a **Purchase bill**, **Tax invoice** or bill payment) and never edited. Every set of postings balances, so for each plant and any period the debits add up to the credits. Each document has exactly one posting set; cancelling it adds a reversing set instead of deleting anything.
_Avoid_: Ledger entry, line item

**Account statement**:
An **Account**'s opening balance, each **Posting** with its document, running balance and closing balance for a date range, computed from postings.
_Avoid_: Ledger report, party statement

**Cost centre**:
A line or department of one plant (Washing Line, Looms, Admin) that spend is charged to. Master data: deactivated, never deleted, and kept by **Fresh start**.
_Avoid_: Department code, cost head

**Cost allocation**:
The split of a **Direct expense**'s taxable value across **Cost centres**, by amount or %, adding up exactly to the paisa. A voucher without one counts as Unallocated in the cost-centre summary.
_Avoid_: Cost split, apportionment

**Smart defaults**:
Debit A/c, HSN/SAC, GST rate and **Cost allocation** (as %) a **Direct expense** fills in from the party's most recent posted voucher, each marked Suggested until changed. A party with no history gets the expense **Account**'s HSN/SAC and GST rate.
_Avoid_: Auto-fill, AI suggestions

**Mistake catcher**:
Inline warnings on a **Direct expense**: net amount 10× or more the party's usual (median of recent posted vouchers), Bill Date in the future or more than 6 months old, GSTIN state not matching the billing address. Never blocks saving.
_Avoid_: Validation, error check

## People and control

**Role**:
A job in the plant that decides which screens a person sees: Plant Head, Gate Security, Weighbridge Operator, Purchase Officer, Shift Supervisor, QC Inspector, Store Keeper, Sales / Dispatch, or Accountant.
_Avoid_: User type, permission, profile

**Approval**:
A Plant Head decision needed before an out-of-policy action goes ahead: a scrap rate above the rate card, a sales discount above the limit, an outward **Gate pass**, a **Direct expense** above the **Expense approval threshold**, a **Payment run** above its threshold, or releasing a **Hold**.
_Avoid_: Authorisation, sign-off, request

**Hold**:
An **Approval** that stops a document's next step until the Plant Head decides: a **Payment hold** stops paying a **Purchase bill**, a **Weight hold** stops a **Gate pass** going OUT. Whether something is on hold is asked of the approvals inbox, never copied onto the document. Approving releases it.
_Avoid_: Block, lock, freeze

**Automation rule**:
A named piece of background work the system does for a plant, switchable per plant, that runs on a schedule (the automation sweep) or when something happens (a weigh slip started, a bill created): draft a **Recurring voucher**, link a **Weigh slip**, raise a **Payment hold**, send the morning summary. Each firing is logged once per key, so running it twice acts once. Alerts go to the bell and messages to the mock outbox.
_Avoid_: Job, trigger, bot, workflow

## Prototype

**Demo data**:
The prototype's pre-built history for both **Plants**, used to show the system in action.
_Avoid_: Sample data, mock data, seed (in prose)

**Fresh start**:
The prototype with the same plants, items, machines, parties and prices as **Demo data**, but no stock, documents or history.
_Avoid_: Empty mode, clean slate, blank data
