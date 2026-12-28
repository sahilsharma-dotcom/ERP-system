# 08: Payment voucher against bills

**What to build:** An Accountant records a Payment voucher to a supplier or service vendor, adjusting it against specific open Purchase bills or Direct Expense vouchers, or on account. Bill payment status follows.

**Blocked by:** 06 (Automatic postings from purchases)

**Status:** ready-for-agent

Spec: story 33. Test ids: TC-MP08-xx.

- [ ] A Payment voucher (Cash/Bank, mode, UTR or cheque no) lists the party's open bills and expense vouchers with outstanding amounts
- [ ] Adjusting can't exceed a bill's outstanding amount; any remainder stays on account
- [ ] A Purchase bill paid through a Payment voucher shows the same paid/part-paid status as one paid through the existing bill payment
- [ ] There is one record of money out: existing bill payments and Payment vouchers don't double-post
