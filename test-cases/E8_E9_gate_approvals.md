# Test Cases: E8 Gate Passes and E9 Approvals

Conventions: [README.md](README.md) · Default fixture: `sales` (has trucks, dispatches and approvals) · Default plant: PLX

---

## S-80 · Gate dashboard

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S80-01 | U | 1 | `api.gate.expected(today)` with 2 open POs due today, 1 PO due tomorrow, and 1 dispatch planned today | 3 entries (2 POs + 1 dispatch). Tomorrow's PO is excluded |
| TC-S80-02 | C | 1 | Three tabs: Expected / Inside / Exited today | Counts on each tab. The Inside cards show the elapsed time |
| TC-S80-03 | C | 1 | A vehicle marked OUT yesterday | Not in "Exited today" |
| TC-S80-04 | C | 2 | Search "1234" | Matches `UK06AB1234` and `UP25T1234` across all tabs |
| TC-S80-05 | C | 3 | A vehicle card | Shows the linked document numbers and a type badge (Inward / Outward / Returnable / Scrap) |
| TC-S80-06 | U | 4 | `api.gate.summary()` | `{ expected, inside, exitedToday, oldestInside: { vehicle, minutes }, overdueReturnable }` |
| TC-S80-07 | E | — | 375px viewport | The tabs and cards are usable. No horizontal scroll |

---

## S-81 · Mark OUT with document check

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S81-01 | U | 1 | `exitChecklist(inward scrap pass)` with tare not recorded | `{ tareWeighed: false }`. `canExit: false` |
| TC-S81-02 | U | 1 | The same with tare recorded | `canExit: true` |
| TC-S81-03 | U | 1 | An outward pass with an invoice and e-way bill no. but **no seal no.** | `canExit: false` until the seal no. is entered at the gate |
| TC-S81-04 | U | 1 | An outward pass with no invoice | `canExit: false` ("Invoice missing") |
| TC-S81-05 | U | 1 | A scrap or returnable pass with an approval `PENDING` / `APPROVED` / `REJECTED` | `canExit` false / true / false |
| TC-S81-06 | C | 1 | Mark OUT on a pass with pending approval | The button is disabled with the text "Awaiting approval" |
| TC-S81-07 | U | 2 | `markOut` when `canExit` | `outAt` = now. Status `CLOSED`. The vehicle moves to "Exited today" |
| TC-S81-08 | U | 2 | `markOut` when not `canExit` | Throws `ExitBlockedError` listing the missing items |
| TC-S81-09 | E | — | Inward scrap: gate IN → gross → unload → tare → gate OUT on mobile | The vehicle appears under Exited today |

---

## S-82 · Returnable gate pass

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S82-01 | U | 1 | `createReturnable({ party, items: [{ desc: 'Die 600mm', qty: 1, mark: 'D-17' }], purpose, expectedReturn: 05-Jan-2027 })` | Pass `PLX/GPR/26-27/0001`, status `PENDING_APPROVAL`. Approval type `GATE_PASS` |
| TC-S82-02 | U | 1 | An expected return date in the past, or no items | Validation error |
| TC-S82-03 | U | 2 | Approve, then gate OUT | Status `OUT` |
| TC-S82-04 | U | 3 | 2 items out. `markReturned` for item 1 only | Status `PARTLY_RETURNED` |
| TC-S82-05 | U | 3 | Then item 2 returned | Status `CLOSED` |
| TC-S82-06 | U | 3 | Return more qty than was sent | Validation error |
| TC-S82-07 | U | 4 | `isOverdue(pass, today 06-Jan)` with expected 05-Jan and status `OUT` / `CLOSED` | `true` / `false` |
| TC-S82-08 | C | 4 | An overdue pass | The row is red. The gate dashboard count and the PH panel (via `api.gate.summary().overdueReturnable`) include it |

---

## S-83 · Gate pass register

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S83-01 | C | 1 | The register | Columns: Pass no., Type, Date, Vehicle, Party, Linked doc, In, Out, Status, Approved by |
| TC-S83-02 | C | 2 | Filter type Returnable + "Overdue returnable" | Only overdue returnable passes |
| TC-S83-03 | C | 1 | Click the linked doc | Opens the GRN / invoice / scrap invoice |

---

## S-90 · Approvals inbox framework

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S90-01 | U | 4 | `registerApprovalType({ type: 'DEMO', title, renderDetail, onApprove, onReject })` | `listApprovalTypes()` includes DEMO |
| TC-S90-02 | U | 4 | Register 'DEMO' twice | Throws `DuplicateRegistrationError` |
| TC-S90-03 | U | 1 | `api.approvals.create({ type: 'DEMO', refId, raisedBy, keyValue })` | The item is `PENDING`. `api.approvals.pendingCount()` increases by 1 |
| TC-S90-04 | U | 1 | Create an item with an unregistered type | Throws `UnknownApprovalTypeError` |
| TC-S90-05 | C | 1 | 2 DEMO + 1 SCRAP_RATE (test-registered) pending | Tabs show counts. The bell shows 3 |
| TC-S90-06 | C | 2 | The list | Title, raised by, raised at, key value and age. Sorted **oldest first** |
| TC-S90-07 | C | 3 | Select an item | The detail panel renders that type's `renderDetail` output |
| TC-S90-08 | U | 3 | Approve | Calls `onApprove(item)` exactly once. Status `APPROVED`, with `decidedBy` and `decidedAt` set |
| TC-S90-09 | U | 3 | `onApprove` throws | The item stays `PENDING`. The error is shown. The count is unchanged |
| TC-S90-10 | U | 3 | Reject with an empty reason / with a reason | Throws / `REJECTED` with `onReject` called once |
| TC-S90-11 | U | 3 | Approve an already-decided item | Throws `AlreadyDecidedError` |
| TC-S90-12 | U | 5 | Approve as SD | `ForbiddenError` |
| TC-S90-13 | C | 5 | As SD | The inbox shows only items **SD raised**, read-only. No Approve or Reject buttons |
| TC-S90-14 | C | 1 | Approve with the bell visible | The bell decrements without a reload |

---

## S-91 · Approval history

| ID | Lvl | AC | Test | Expected |
|---|---|---|---|---|
| TC-S91-01 | C | 1 | After 1 approved, 1 modified-and-approved and 1 rejected | 3 rows with type, document, decision, original → final values (only for the modified one), reason, decided by, decided at |
| TC-S91-02 | C | 2 | Filter decision = Rejected | 1 row |
| TC-S91-03 | U | 1 | Pending items | Not in the history |
