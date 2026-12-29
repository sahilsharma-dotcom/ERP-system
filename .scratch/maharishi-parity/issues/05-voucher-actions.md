# 05: Copy From, attachments, cancel and Debit/Credit notes

**What to build:** An Accountant can Copy From an earlier voucher of the same party into a new Open voucher, attach a scanned bill (file name recorded), cancel a posted voucher with a reason (which writes reversing postings), and raise a Debit Note or Credit Note against a posted voucher from its Cr/Dr Note tab.

**Blocked by:** 02 (Direct Expense voucher)

**Status:** done

Spec: stories 21–24. Test ids: TC-MP05-xx.

- [x] Copy From lists the party's earlier vouchers and copies lines, accounts and allocation, not Doc No, Bill No or dates
- [x] Attachment tab records file name, size and uploader (no real storage)
- [x] Cancelling a posted voucher needs a reason and writes reversing postings; the statement nets to zero for it and both entries are visible
- [x] Open vouchers can be deleted; Posted ones can only be cancelled
- [x] Debit Note and Credit Note are vouchers (DN/CN numbering) that reference the original voucher, post the reverse direction, and can't exceed the original's amount
- [x] The original voucher's Cr/Dr Note tab lists its notes and its net amount after notes

**Notes (implementation):** notes are numbered DBN/CRN (DN is the dispatch note). A note posts the original's lines reversed, scaled to the note amount (tax reversed in proportion); "amount" is the voucher total (sum of debits). Cancellation reversals are dated on the voucher date. Copy From copies every field stored on `voucher.expense` other than the per-bill ones, so a cost allocation stored there (ticket 04) is carried into the template; the expense screen's `applyCopy` must also load it into the form.
