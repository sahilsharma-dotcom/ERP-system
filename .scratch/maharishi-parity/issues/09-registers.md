# 09: Day Book, GST input register, RCM register and CSV export

**What to build:** An Accountant sees a Day Book of all vouchers for a date, a GST input register for a month (party, GSTIN, bill no/date, taxable, CGST, SGST, IGST, RCM flag, eligible Y/N), and an RCM liability register for a month, and can export any statement or register to CSV.

**Blocked by:** 02 (Direct Expense voucher), 06 (Automatic postings from purchases)

**Status:** ready-for-agent

Spec: stories 45–48. Test ids: TC-MP09-xx.

- [ ] The Day Book lists every voucher and automatic posting for a date with type, number, party and amount
- [ ] The GST input register includes Purchase bills, Self-invoices and Direct Expenses; Input = N lines show as not eligible
- [ ] RCM register totals match the RCM payable account balance for the month
- [ ] CSV export of statement, Day Book and both registers has the same rows and totals as the screen
- [ ] Cancelled vouchers are excluded from the registers (or shown struck through with zero effect), consistently
