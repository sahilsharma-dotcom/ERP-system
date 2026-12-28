# 07: Automatic postings from sales, and Receipt vouchers

**What to build:** Tax invoices and Scrap sales post to the books automatically, and a cancelled Tax invoice reverses its posting. An Accountant records a Receipt voucher from a customer or scrap buyer and adjusts it against specific invoices or keeps it on account.

**Blocked by:** 06 (Automatic postings from purchases)

**Status:** ready-for-agent

Spec: stories 35, 40–42. Test ids: TC-MP07-xx.

- [ ] A Tax invoice posts Dr customer, Cr Sales + output GST
- [ ] A cancelled Tax invoice writes reversing postings
- [ ] A Scrap sale posts Dr scrap buyer, Cr Scrap sales + GST
- [ ] A Receipt voucher (Cash/Bank, mode, reference) can be adjusted against one or more open invoices or left on account; it can't over-adjust an invoice
- [ ] An invoice shows its received and outstanding amounts
- [ ] Tested by driving the real sales interfaces and asserting statements
