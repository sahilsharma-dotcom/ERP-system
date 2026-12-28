# 21: My Next Tasks and morning summary

**What to build:** The Accountant and Weighbridge Operator open the ERP to My Next Tasks: vouchers to finish, approvals they're waiting on, payments due, holds to resolve, and open weigh slips missing a second weight. Bills due in 3 days and overdue bills raise payment due alerts. At 8:00 each day the sweep writes a morning summary for the Plant Head to the outbox: trucks and net MT yesterday, expenses booked, payments due today, approvals waiting.

**Blocked by:** 03 (Expense voucher approval), 11 (Weighbridge register), 16 (Automations foundation)

**Status:** ready-for-agent

Spec: stories 77, 82, 84. Test ids: TC-MP21-xx.

- [ ] My Next Tasks is computed from module interfaces (nothing stored); each item links to its record
- [ ] Payment due alerts fire once per bill per bucket (due soon, overdue)
- [ ] The morning summary is generated once per day per plant by the sweep, from a fixed template (no AI)
- [ ] Each part of the summary links to its source screen
