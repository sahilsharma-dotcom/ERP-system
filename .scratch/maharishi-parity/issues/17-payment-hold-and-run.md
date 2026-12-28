# 17: Payment hold and payment run

**What to build:** A Purchase bill whose amount differs from its GRN value beyond a tolerance (default 1%) is put on payment hold automatically and can't be paid until the Plant Head approves the difference, seeing PO rate, GRN quantity and billed amount side by side. An Accountant runs a payment run: pick a due date, see unpaid bills due by then grouped by party, tick some, and get Payment vouchers drafted in one go. A run whose total exceeds a threshold needs the Plant Head's approval before its vouchers post.

**Blocked by:** 08 (Payment voucher against bills), 16 (Automations foundation)

**Status:** ready-for-agent

Spec: stories 66–69. Test ids: TC-MP17-xx.

- [ ] The payment hold is raised by an event rule when a bill is created and logged in the automation log
- [ ] Paying a held bill is refused through both the bill payment and the Payment voucher; approving releases it
- [ ] A payment run drafts one Payment voucher per party, adjusted against the ticked bills
- [ ] A run over its threshold raises a "Payment run" approval; approval posts all its vouchers atomically, rejection posts none
- [ ] Held bills are shown in the run but can't be ticked
