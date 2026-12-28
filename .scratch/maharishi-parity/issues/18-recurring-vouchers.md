# 18: Recurring vouchers

**What to build:** An Accountant sets up a recurring voucher once (rent, electricity, security contract) from an existing Direct Expense, with a frequency and day of month. On the due date the sweep drafts it as an Open voucher and notifies the Accountant, who checks and posts it.

**Blocked by:** 02 (Direct Expense voucher), 16 (Automations foundation)

**Status:** ready-for-agent

Spec: story 76. Test ids: TC-MP18-xx.

- [ ] A recurring definition stores party, accounts, lines, allocation, frequency (monthly/quarterly) and day; it can be paused or ended
- [ ] The sweep drafts exactly one Open voucher per definition per period, even if run repeatedly or late (catches up missed periods once each)
- [ ] The drafted voucher shows it came from a recurring definition, and the Bill No is left for the Accountant
- [ ] Recurring definitions survive Fresh start
