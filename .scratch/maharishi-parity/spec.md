# Spec: Parity with Maharishi (Financial Accounting vouchers and a Weighbridge register)

Status: ready-for-agent

## Problem Statement

Pashupati Polytex runs its plants on Maharishi, an old Windows desktop ERP. The prototype exists to show something better than Maharishi, but staff who use Maharishi every day will notice anything it does that the prototype can't. Maharishi's top menu has Financial Accounting, Sales, Purchase, Inventory, Gate Entry, Weighbridge, Jobwork, Quality Control, Production and Payroll.

The prototype already covers Sales, Purchase, Inventory, Gate Entry, Quality Control and Production. Two areas are visibly missing or thin:

- **Financial Accounting.** There is nowhere to enter a voucher. The Direct Expenses Entry screen staff use daily for hotel, freight, repairs and similar spends has no equivalent. Debit and credit accounts, GST input with RCM, cost allocation, employee expense approval, debit and credit notes, and attachments are all absent. Purchase bills record payments, but nothing rolls up into an account statement.
- **Weighbridge.** Weighing exists only inside the Scrap receipt flow. Maharishi treats the weighbridge as its own register: every truck that is weighed (sales dispatch, RM receipt, scrap sale, empty vehicle) gets a weigh slip. The prototype cannot show that register.

When a plant head compares the two systems side by side, those gaps undercut the pitch.

## Solution

Add an **Accounts** area and a standalone **Weighbridge register** to the prototype. Both should be visibly cleaner than Maharishi's orange grid forms while carrying the same fields, so a Maharishi user recognises every field they rely on.

- **Accounts**:
  - an Account master (the chart of accounts, grouped under heads)
  - voucher entry for Direct Expense, Payment, Receipt, Journal and Debit/Credit Note
  - GST input handling per line (HSN/SAC, Input Y/N, RCM Y/N, tax rate, pack and discount)
  - cost allocation across cost centres
  - employee expense approval routed through the existing approvals inbox
  - "Copy From" an earlier voucher
  - attachments (file name only, mocked)
  - an Account statement view
  - a GST input register
- **Automatic posting.** Documents the prototype already raises post to the same ledger: Purchase bills, Self-invoices, payments, Tax invoices and Scrap sales. Account statements therefore show real activity from day one of Demo data.
- **Weighbridge register**:
  - one screen for the Weighbridge Operator listing every weigh slip at the plant, whatever it was for
  - gross and tare capture for any vehicle
  - a slip that can be linked to a Scrap receipt, a Dispatch, a GRN or a Scrap sale, or left unlinked (empty or third-party weighing)
  - the Scrap receipt flow writes its weighing into the register instead of keeping its own

**Workflows and automations** go beyond Maharishi:
- **Holds that stop money or trucks leaving wrongly**: a payment hold on a bill that doesn't match its GRN, a weight hold on a short-loaded dispatch, and approval of a payment run.
- **A month-end GST checklist.**
- **Rule-based automations** the Plant Head can see and switch off:
  - approval reminders
  - recurring vouchers
  - payment due alerts
  - smart defaults and a mistake catcher on vouchers
  - weigh slips that link themselves to their Gate pass
  - unusual tare alerts
  - a morning summary
  - My Next Tasks

Each automation leaves a log entry, and outbound messages are shown in a mocked WhatsApp outbox.

## User Stories

### Account master

1. As an accountant, I want a chart of accounts grouped under heads (Expenses, Income, Assets, Liabilities, Bank & Cash, Duties & Taxes, Sundry Debtors, Sundry Creditors), so that every voucher line lands under a recognisable head.
2. As an accountant, I want every existing Party to appear automatically as an account (suppliers under Sundry Creditors, customers and scrap buyers under Sundry Debtors), so that I don't maintain parties twice.
3. As an accountant, I want to add an expense account such as "Hotel Boarding & Lodging" or "Freight Inward", so that I can classify a new kind of spend.
4. As an accountant, I want to mark an expense account with a default HSN/SAC code and GST rate, so that a voucher line pre-fills the tax.
5. As an accountant, I want to deactivate an account that is no longer used, without deleting its history, so that old vouchers still read correctly.
6. As an accountant, I want to search accounts by name or head, so that picking a Debit A/c on a voucher is quick.
7. As an accountant, I want to define cost centres per plant (e.g. Washing Line, Fibre Line, Admin, Looms, Printing), so that I can allocate expenses.

### Direct expense voucher

8. As an accountant, I want to enter a Direct Expense voucher with Doc No (auto), Doc Date, the vendor's Bill No and Bill Date, so that I can book a vendor bill that isn't a stock purchase.
9. As an accountant, I want to pick "Bill From" from Parties and see its address, GSTIN, PAN and state filled in, so that I don't retype them.
10. As an accountant, I want to add a new service vendor from the voucher if it doesn't exist, so that I'm not blocked mid-entry.
11. As an accountant, I want to set "Ship From" separately from "Bill From", so that a bill raised by a head office for a branch service is recorded correctly.
12. As an accountant, I want to choose the Debit A/c (expense) and see the Credit A/c default to the party, so that the double entry is right without thinking.
13. As an accountant, I want to choose the input type (GST Input / No Input / Ineligible), so that the voucher tells me whether ITC can be claimed.
14. As an accountant, I want to add item lines with Item/Service name, HSN/SAC, Unit, Nos, Received qty, Billed qty, Rate and Amount, so that the voucher mirrors the vendor bill.
15. As an accountant, I want each line to carry RCM Y/N and Input Y/N flags, so that I can handle reverse charge and blocked credit per line.
16. As an accountant, I want the tax type and split (CGST+SGST within Uttarakhand, IGST for out-of-state) chosen automatically from the place of supply, so that I don't apply the wrong tax.
17. As an accountant, I want Pack % and Disc % per line with the amounts calculated, so that packing charges and discounts on the bill are captured.
18. As an accountant, I want an Item Total tab showing taxable value, each tax, RCM liability and the net amount, so that I can tick it against the paper bill.
19. As an accountant, I want the voucher to refuse saving when Bill No repeats for the same party in the same financial year, so that a bill isn't booked twice.
20. As an accountant, I want to save a voucher as Open (draft) and finish it later, so that I can enter bills as they arrive.
21. As an accountant, I want to "Copy From" an earlier voucher of the same party, so that a monthly recurring bill takes seconds.
22. As an accountant, I want to attach the scanned bill (file name recorded), so that an auditor can trace it.
23. As an accountant, I want to raise a Debit Note or Credit Note against a saved voucher from its Cr/Dr Note tab, so that short supply or rate differences are adjusted against the original bill.
24. As an accountant, I want to cancel a posted voucher with a reason, which reverses its postings, so that mistakes are corrected without deleting history.

### Employee expenses and approval

25. As an accountant, I want to mark a Direct Expense as an employee's expense ("Exps of Emp") and name who approved it ("Aprov by Emp"), so that travel and lodging claims are traceable to a person.
26. As a Plant Head, I want Direct Expense vouchers above a configurable amount to arrive in my approvals inbox, so that I control large discretionary spends.
27. As a Plant Head, I want to approve, reject with a reason, or modify the amount of an expense voucher in the inbox, the same way I handle rate approvals, so that I don't learn a new workflow.
28. As an accountant, I want a "List of Pending Approval" on the voucher screen, so that I can chase vouchers stuck with the Plant Head.
29. As an accountant, I want an unapproved voucher to stay Open and not post to accounts, so that unapproved spends don't distort statements.

### Cost allocation

30. As an accountant, I want to split a voucher's taxable amount across cost centres by amount or %, so that I know which line or department incurred it.
31. As an accountant, I want the allocation to refuse saving when it doesn't add up to the taxable value, so that nothing is left unallocated.
32. As a Plant Head, I want a cost-centre summary for a date range, so that I can see what each line spends on beyond raw material.

### Payment, receipt and journal

33. As an accountant, I want a Payment voucher (Cash / Bank, mode, UTR or cheque no) against a party, adjusted against specific open bills or on account, so that creditor balances fall correctly.
34. As an accountant, I want payments already recorded on Purchase bills to appear as Payment vouchers, so that there is one place to see money out.
35. As an accountant, I want a Receipt voucher against a customer or scrap buyer, adjusted against Tax invoices or Scrap sales, so that debtor balances fall correctly.
36. As an accountant, I want a Journal voucher with any number of debit and credit lines that must balance, so that I can book provisions, transfers and corrections.
37. As an accountant, I want every voucher numbered per plant, voucher type and financial year (e.g. PLX/DE/2026-27/0001), so that the numbering looks familiar and is audit-friendly.

### Automatic postings from existing documents

38. As an accountant, I want a Purchase bill to post automatically (Dr purchases + input GST, Cr supplier), so that I don't re-enter stock purchases.
39. As an accountant, I want a Self-invoice under RCM to post the RCM liability and the matching input credit, so that reverse charge on scrap from unregistered dealers is visible.
40. As an accountant, I want a Tax invoice to post (Dr customer, Cr sales + output GST), so that sales appear in the books.
41. As an accountant, I want a Scrap sale to post (Dr scrap buyer, Cr scrap sales + GST), so that scrap income appears in the books.
42. As an accountant, I want a cancelled Tax invoice to reverse its posting, so that books follow documents.
43. As an accountant, I want each posting to link back to the document that caused it, so that I can drill from a statement line to the bill or invoice.

### Statements and registers

44. As an accountant, I want an Account statement for any account and date range with opening balance, each entry, running balance and closing balance, so that I can answer "what do we owe this vendor?".
45. As an accountant, I want a Day Book of all vouchers for a date, so that I can review the day's entries.
46. As an accountant, I want a GST input register for a month (party, GSTIN, bill no/date, taxable, CGST, SGST, IGST, RCM flag, eligible Y/N), so that I can reconcile ITC with the GST portal.
47. As an accountant, I want an RCM liability register for a month, so that I know the reverse-charge tax to pay in cash.
48. As an accountant, I want to export any statement or register to CSV, so that I can hand it to the CA.
49. As a Plant Head, I want creditor and debtor balances (top 10) on a small Accounts card, so that I see money owed both ways without opening Accounts.

### Weighbridge register

50. As a Weighbridge Operator, I want one register listing every weigh slip at my plant for the day, with vehicle no, purpose, gross, tare, net and status, so that I see all weighbridge traffic in one place.
51. As a Weighbridge Operator, I want to start a weighment for any vehicle by entering its number and purpose (Scrap inward, RM inward, Sales dispatch, Scrap sale, Empty/Other), so that I'm not limited to scrap trucks.
52. As a Weighbridge Operator, I want to capture the first weight and later the second weight, with the system working out which is gross and which is tare, so that inward and outward trucks both work.
53. As a Weighbridge Operator, I want the "capture from weighbridge" button to simulate a reading as it does today, so that the demo flows without hardware.
54. As a Weighbridge Operator, I want weights outside the allowed range refused with a clear message, so that keying errors don't reach stock.
55. As a Weighbridge Operator, I want to link a weigh slip to its Gate pass and its document (Scrap receipt, Dispatch, GRN, Scrap sale), so that the net weight follows the truck.
56. As a Weighbridge Operator, I want to print a weigh slip with slip no, vehicle, party, gross, tare, net, times and operator, so that the driver has proof of weight.
57. As a Weighbridge Operator, I want to charge a fee on a third-party (unlinked) weighment, so that outside trucks using our weighbridge are recorded.
58. As a Purchase Officer, I want the Scrap receipt to read its net weight from the linked weigh slip, so that there's one source of weight.
59. As a Sales / Dispatch user, I want a Dispatch to show its loaded net weight from the linked weigh slip and warn when it differs from the invoiced weight beyond a tolerance, so that short or over loading is caught at the gate.
60. As a Plant Head, I want a weighbridge summary (trucks and net MT by purpose, per day), so that I see inbound and outbound tonnage.

### Cross-cutting

61. As any user, I want Accounts and Weighbridge to follow the plant I'm logged into (PLX or PLM), so that books and registers never mix plants.
62. As a demo presenter, I want Demo data to include about 30 days of vouchers (expenses, payments, receipts, a few journals and notes) and weigh slips consistent with the existing receipts and dispatches, so that every new screen looks lived-in.
63. As a demo presenter, I want Fresh start to keep the Account master and cost centres but clear vouchers and weigh slips, so that I can demo entry from zero.
64. As a new user, I want an Accounts role (Accountant) in the role switcher, so that the presenter can show the accountant's view.
65. As any user, I want global search to find vouchers by number, party or bill no, and weigh slips by slip no or vehicle no, so that I can jump to them.

### Workflows

66. As an accountant, I want a Purchase bill whose amount differs from its GRN value beyond a tolerance (default 1%) to be put on **payment hold** until the Plant Head approves the difference, so that we never pay for more than we received.
67. As a Plant Head, I want the payment hold to arrive in my approvals inbox showing the PO rate, the GRN quantity and the billed amount side by side, so that I can approve or reject in one look.
68. As an accountant, I want a **payment run**: pick a due date, see every unpaid bill due by then grouped by party, tick the ones to pay, and get Payment vouchers drafted in one go, so that weekly dealer payments take minutes.
69. As a Plant Head, I want a payment run whose total exceeds a threshold to need my approval before its vouchers post, so that large cash outflows are controlled.
70. As a Sales / Dispatch user, I want a Dispatch whose weigh-slip net weight differs from the invoiced weight beyond tolerance (default 0.5%) to put its Gate pass on **weight hold**, so that the truck can't be marked OUT until someone decides.
71. As a Plant Head, I want to release a weight hold with a reason, or send the Dispatch back for reloading, so that short or over loading is handled deliberately.
72. As an accountant, I want a **month-end GST checklist** for the plant: RCM payable for the month, GST input booked, vouchers still Open or Pending approval, and Self-invoices missing, each with a link, so that I close the month without hunting.

### Automations

73. As a Plant Head, I want an **Automations** page listing every rule for my plant with an on/off switch, its last run and how many times it fired, so that I can see and control what the ERP does by itself.
74. As any user, I want every action an automation takes to appear in an **automation log** (when, which rule, which record, what it did), so that nothing happens invisibly.
75. As a Plant Head, I want approvals pending longer than a set time (default 4 hours) to send me a **reminder**, and after a longer time (default 24 hours) to be flagged as overdue on the dashboard, so that trucks and vouchers don't wait on me.
76. As an accountant, I want **recurring vouchers** (rent, electricity, security contract) set up once with a frequency and day of month, and drafted automatically as Open on the due date, so that I only check and post them.
77. As an accountant, I want **payment due alerts**: bills due in the next 3 days and overdue bills appear in the bell and in my task list, so that we don't miss dealer payment promises.
78. As an accountant, I want the voucher screen to fill in **smart defaults** from the party's last vouchers (Debit A/c, HSN/SAC, GST rate, cost centre split), so that a repeat vendor needs almost no typing.
79. As an accountant, I want a **mistake catcher** on vouchers that warns about an amount 10× the party's usual, a Bill Date in the future or more than 6 months old, and a GSTIN state that doesn't match the address, so that keying errors are caught before posting.
80. As a Weighbridge Operator, I want a new weigh slip to **link itself** to the open Gate pass with the same vehicle number, so that I don't pick it by hand.
81. As a Weighbridge Operator, I want an **unusual tare alert** when a vehicle's empty weight differs from its average over past visits by more than a set % (default 2%), so that tampered or swapped vehicles are noticed.
82. As a Plant Head, I want a **morning summary** generated each day at 8:00: trucks and net MT yesterday, expenses booked, payments due today, approvals waiting, so that I start the day informed.
83. As a Plant Head, I want reminders and the morning summary to also appear in a **message outbox** marked "Demo: WhatsApp not sent", so that the client sees how WhatsApp alerts would work without a real integration.
84. As an Accountant or Weighbridge Operator, I want **My Next Tasks** on my home screen (vouchers to finish, approvals I'm waiting on, payments due, holds to resolve, open weigh slips missing a second weight), so that I open the ERP to my work, not a menu.
85. As a demo presenter, I want a "Run automations now" control on the Automations page (and in the devkit), so that I can show time-based rules without waiting for the clock.

## Implementation Decisions

- **New Accounts module**, owning:
  - the Account master, Cost centres, Vouchers (all five types) and Postings
  - **its interface is the seam**: screens and other modules talk to it only through `api.accounts`
  - its central operation is "post a balanced set of entries for a source document"
  - every voucher type and every automatic posting goes through that one operation, which enforces debit = credit and stamps plant, financial year and source reference
- **Postings are derived, not edited**:
  - a voucher's postings are rebuilt from the voucher when it moves to Posted
  - cancelling a voucher writes reversing postings
  - Account balances and statements are computed from postings, never stored
- **Automatic postings use the existing domain events**: bill created, payment recorded, invoice created/cancelled and scrap sale invoiced.
  - The Accounts module listens to them; the owning modules (procurement, sales) gain no knowledge of accounts.
  - Each posting carries a reference to its source document.
- **Party accounts are virtual**:
  - every Party is shown as an account under Sundry Creditors or Sundry Debtors by its type
  - no copy is stored, so the Party master stays the single source of truth
  - expense, income, tax, bank and cash accounts are stored in the Account master
- **New collections**: accounts, costCentres, vouchers, postings and weighSlips. They are added to the store schema and to the master collections where appropriate:
  - accounts and costCentres survive Fresh start
  - vouchers, postings and weighSlips do not
- **Voucher state**: Open → (Pending approval) → Posted → Cancelled.
  - Only Posted vouchers have postings.
  - Pending approval only applies to Direct Expense over the plant's threshold (a new PlantSettings field, defaulting to ₹25,000).
- **Approval**: a new approval type "Expense voucher" is registered with the existing approvals registry. Its approve handler posts the voucher inside the approval transaction, following the rate approval pattern.
- **Numbering**: the existing document numbering, with new document types DE, PV, RV, JV, DN, CN and WS (weigh slip).
- **GST on voucher lines**:
  - tax is split as CGST+SGST when the party's state code equals the plant's (05) and IGST otherwise
  - RCM lines post output liability and, when Input = Y, matching input credit
  - Input = N lines put the tax into the expense cost
- **Duplicate bill guard**: same party + same vendor Bill No + same financial year is refused.
- **Weighbridge module**:
  - owns weigh slips
  - first weight/second weight capture, gross = max and tare = min
  - reuses the existing weight validation and simulated capture
  - a weigh slip optionally references a Gate pass and one document by type and id
  - the Scrap receipt flow creates a weigh slip and reads net weight from it, replacing its own gross/tare fields as the source of truth (expand–contract: add the slip alongside, then switch readers, then remove the old fields)
- **Roles**: add Accountant (code AC, desktop).
  - Weighbridge Operator gains the Weighbridge register in navigation.
  - Plant Head sees both areas.
- **Holds are approvals.** Payment hold, payment run and weight hold are new approval types in the existing registry, so they appear in the existing inbox and bell. A held Purchase bill refuses payment and a held Gate pass refuses mark OUT, enforced by the owning module through one "is this on hold?" question to the approvals interface (no copied status field).
- **New Automations module**:
  - Each rule is registered like an approval type. A rule has:
    - an id, a title and the plant settings it reads (thresholds, times)
    - a trigger: either a domain event or a time schedule
    - an action
  - The module owns the rule switches (in PlantSettings), the automation log and the message outbox.
- **Time-based rules run in an idempotent sweep**, `run(now)`.
  - It is called on login, every minute while the app is open, and by "Run automations now".
  - Each firing is keyed by rule + subject + period (e.g. `reminder:approval-123:4h`, `recurring:rent:2026-12`), so running the sweep twice never acts twice.
  - Tests pass `now` explicitly; no real timers in tests.
- **Event-based rules** (auto-link weigh slip, unusual tare, payment hold on bill creation) subscribe to the existing domain events and run inside the triggering transaction. A failing rule logs the failure and never blocks the user's save.
- **Outbound messages are mocked**: the outbox is a collection rendered as a phone-style message list, every item badged "Demo: not sent". There is no real WhatsApp or email integration.
- **Smart defaults and the mistake catcher are pure rules over the party's past vouchers.** No AI. Warnings never block saving, except where a stated guard already does (the duplicate bill guard).
- **My Next Tasks is a query, not a store.** It is computed per role from the same module interfaces (open vouchers, holds, dues, open weigh slips), so it can't drift.
- **New collections**: recurringVouchers, automationLog and outbox. recurringVouchers survives Fresh start; the log and outbox don't.
- **Look**: the existing light theme and form patterns (RHF + Zod, data tables), not Maharishi's layout. Field labels match Maharishi's wording where a user would look for them (Bill From, Debit A/c, Credit A/c, RCM Y/N, Input Y/N, Cost Allocation, Copy From, Cr/Dr Note, Attachment).

## Testing Decisions

- **Good tests exercise behaviour through the module's interface.** For Accounts that means `api.accounts` (create, post, cancel and approve vouchers; read statements and registers) and asserting the results callers see: balances, register rows and refusals. Tests never inspect stored postings directly.
- **Seams to test at**, from highest to lowest:
  1. **`api.accounts` and `api.weighbridge`**: the main surface. Most behaviour (double-entry balance, GST split, RCM, duplicate bill guard, cancel reversal, cost allocation sum, statement running balance, gross/tare ordering, weight limits) is covered here.
  2. **Domain events → Accounts**: tested end-to-end by driving the existing procurement and sales interfaces (create bill, record payment, create and cancel invoice, invoice scrap sale), then asserting the Account statement. No event is faked.
  3. **Approvals inbox**: approving an expense voucher through the existing approvals interface posts it; rejecting it leaves no postings (atomicity, like the existing approval atomicity test).
  4. **Screens**: RTL tests for the voucher entry, account statement, GST input register and weighbridge register pages, at the level of the existing page tests. Playwright e2e for one happy path: book a hotel expense over threshold, approve as Plant Head, see it on the statement.
- **Automations are tested through `api.automations`**:
  - Arrange domain state with the real module interfaces, call `run(now)` with a fixed time, and assert on the log, outbox, bell and drafted records.
  - Every time-based rule gets a "run twice, act once" test.
  - Every rule gets a "switched off, does nothing" test.
- **Holds are tested at the owning module's interface**: paying a held bill is refused, and marking a held Gate pass OUT is refused. Approving through the inbox releases the hold.
- **Invariants worth a dedicated test**:
  - sum of all debits = sum of all credits for any plant and period
  - Demo data passes that invariant and every Purchase bill/Tax invoice has exactly one posting set
- **Prior art**:
  - procurement service tests and the approval atomicity test (service and approval seam)
  - the weighbridge page test in procurement (weighing UI)
  - inventory ledger tests (running balance statements)
  - the Fresh start smoke test (new routes render in empty mode)
- **Test names start with the new TC id** for the slice, following the project convention.

## Out of Scope

- Payroll (Maharishi has it; usually a separate product, and HR was excluded from the prototype).
- Jobwork / ITC-04 challans (the original scope says all processing is in-house; unconfirmed with the client).
- Trial balance, P&L, balance sheet, year-end closing, bank reconciliation, TDS.
- Live GST portal (GSTR-2B) matching, e-invoice IRN, real weighbridge hardware.
- Multi-currency and export vouchers.
- Real file storage for attachments (file name only).
- Real WhatsApp, SMS or email sending (outbox is mocked).
- AI features from the automation ideas doc (morning briefing wording, read a document, voice entry, ask-or-do). The morning summary here is a fixed template.
- GST TDS on registered scrap dealers (sources disagree on the rule; confirm with the client's CA first).

## Further Notes

- **This spec was synthesised without answers to four open questions:**
  1. Parity depth: I assumed vouchers plus Weighbridge, without Payroll and Jobwork.
  2. Accounting depth: I assumed vouchers, statements and registers, with no financial statements.
  3. Whether job work really never happens.
  4. Screenshots of Maharishi's other menus.

  If the client's answers differ, revise Out of Scope and the voucher list before `/to-tickets`.
- **The Maharishi screenshot contains a real vendor's name and GSTIN.** Use it only as a field reference. Demo data stays generic, with placeholder GSTINs.
- **New domain terms to add to GLOSSARY.md when the first ticket lands**: Account, Account head, Voucher, Direct expense, Posting, Cost centre, Weigh slip (sharpening the existing "Weigh slip" entry), Debit note, Credit note.
- **This spec overlaps architecture review candidate #6** (one GRN module). If the GRN module is deepened first, the GRN-linked weigh slip becomes simpler.
