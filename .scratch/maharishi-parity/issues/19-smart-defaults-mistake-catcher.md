# 19: Smart defaults and mistake catcher on vouchers

**What to build:** When an Accountant picks a party on a Direct Expense, the voucher fills Debit A/c, HSN/SAC, GST rate and cost-centre split from the party's last vouchers. As they type, a mistake catcher warns about an amount 10× the party's usual, a Bill Date in the future or more than 6 months old, and a GSTIN state that doesn't match the address.

**Blocked by:** 04 (Cost centres and cost allocation)

**Status:** ready-for-agent

Spec: stories 78–79. Test ids: TC-MP19-xx.

- [ ] Defaults come from the party's most recent posted voucher; a party with no history gets the expense account's defaults
- [ ] Every defaulted field is visibly marked as suggested and can be changed
- [ ] Each warning appears inline with its reason and never blocks saving (only the existing duplicate guard blocks)
- [ ] Pure rules over past vouchers; no AI
