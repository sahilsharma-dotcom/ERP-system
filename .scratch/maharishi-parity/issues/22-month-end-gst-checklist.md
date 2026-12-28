# 22: Month-end GST checklist

**What to build:** An Accountant opens a month-end GST checklist for the plant and month: RCM payable for the month, GST input booked, vouchers still Open or Pending approval, and Scrap receipts whose Self-invoice is missing, each with a count and a link to the records.

**Blocked by:** 09 (Day Book, GST input register, RCM register and CSV export)

**Status:** ready-for-agent

Spec: story 72. Test ids: TC-MP22-xx.

- [ ] Totals match the GST input and RCM registers for the same month
- [ ] Each check shows a tick when clear and a count with a link when not
- [ ] Selecting another month recomputes everything
