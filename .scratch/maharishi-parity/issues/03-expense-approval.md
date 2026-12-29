# 03: Expense voucher approval

**What to build:** A Direct Expense above the plant's threshold (default ₹25,000, a new plant setting) goes to Pending approval instead of posting. It arrives in the Plant Head's existing approvals inbox, where they approve, reject with a reason, or modify the amount. Approval posts the voucher in the same transaction. The voucher can record "Exps of Emp" and "Aprov by Emp", and the voucher screen has a "List of Pending Approval".

**Blocked by:** 02 (Direct Expense voucher)

**Status:** done

Spec: stories 25–29. Test ids: TC-MP03-xx.

- [x] Voucher states are Open → Pending approval → Posted (and later Cancelled); only Posted vouchers have postings
- [x] Over-threshold posting moves the voucher to Pending approval and raises an "Expense voucher" approval (new approval type in the existing registry)
- [x] Approving posts it atomically; if posting throws, the approval is rolled back too (like the existing approval atomicity test)
- [x] Rejecting returns the voucher to Open with the reason and no postings
- [x] Modify changes the amount before posting and the statement shows the modified amount
- [x] "Exps of Emp" and "Aprov by Emp" are recorded and shown on the voucher and in the inbox detail
- [x] "List of Pending Approval" on the voucher screen lists this plant's pending expense vouchers
- [x] The threshold is editable in plant settings
