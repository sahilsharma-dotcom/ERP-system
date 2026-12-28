# 02: Direct Expense voucher

**What to build:** An Accountant enters a Direct Expense voucher matching Maharishi's Direct Expenses Entry screen: Doc No (auto), Doc Date, vendor Bill No and Bill Date, Bill From (Party with address, GSTIN, PAN, state filled in), Ship From, Debit A/c (expense) with Credit A/c defaulting to the party, input type, and item lines (Item/Service, HSN/SAC, Unit, Nos, Rec Qty, Bill Qty, Rate, Amount, RCM Y/N, Input Y/N, tax type, Pack %, Disc %). They save it as Open or post it, and the posting appears on the expense and party statements.

**Blocked by:** 01 (Accounts foundation)

**Status:** ready-for-agent

Spec: stories 4, 8–20. Test ids: TC-MP02-xx.

- [ ] An expense account can carry a default HSN/SAC and GST rate, which pre-fill a new line
- [ ] Picking Bill From fills address, GSTIN, PAN and state; a new service vendor (Party kind SERVICE) can be added from the voucher
- [ ] Tax splits CGST+SGST when the party's state code equals the plant's, IGST otherwise
- [ ] RCM = Y lines post an RCM liability; with Input = Y they also post a matching input credit
- [ ] Input = N lines add the tax to the expense cost instead of input GST
- [ ] Pack % and Disc % per line calculate correctly; the Item Total tab shows taxable value, each tax, RCM liability and net amount
- [ ] Saving is refused when the same party has the same vendor Bill No in the same financial year
- [ ] Open vouchers have no postings; posting creates balanced postings and a DE number (PLX/DE/2026-27/0001)
- [ ] Labels use Maharishi's wording (Bill From, Debit A/c, Credit A/c, RCM Y/N, Input Y/N) in the prototype's light theme
- [ ] Tests through `api.accounts` cover the GST split, RCM, Input = N, the duplicate guard and Open vs Posted; a page test covers entry
