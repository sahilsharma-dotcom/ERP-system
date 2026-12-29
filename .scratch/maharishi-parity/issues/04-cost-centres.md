# 04: Cost centres and cost allocation

**What to build:** An Accountant defines cost centres per plant and uses "Cost Allocation" on a Direct Expense to split its taxable amount across them by amount or %. A Plant Head sees a cost-centre summary for a date range.

**Blocked by:** 02 (Direct Expense voucher)

**Status:** done

Spec: stories 7, 30–32. Test ids: TC-MP04-xx.

- [x] Cost centres can be added and deactivated per plant, and are seeded (PLX: Washing Line, Fibre Line, Admin; PLM: Tape Line, Looms, Printing, Admin)
- [x] Allocation by amount or %; saving is refused unless it adds up to the taxable value exactly (rounding handled to the paisa)
- [x] A voucher with no allocation is allowed and shows as "Unallocated" in the summary
- [x] The cost-centre summary for a date range shows the total per cost centre, with drill-down to vouchers
- [x] Cost centres survive Fresh start
