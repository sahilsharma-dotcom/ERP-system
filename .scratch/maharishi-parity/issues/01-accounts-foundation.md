# 01: Accounts foundation: chart of accounts, Journal voucher, Account statement

**What to build:** An Accountant can log in (new role), open Accounts, see a chart of accounts grouped under heads with every Party shown automatically as a Sundry Creditor or Sundry Debtor, add an expense account, enter a balanced Journal voucher and see it on the Account statement with opening, running and closing balance. This is the tracer bullet for the Accounts module: its one central operation, "post a balanced set of entries for a source document", exists and is used by the Journal voucher.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Spec: `.scratch/maharishi-parity/spec.md` (stories 1–3, 5–6, 36–37, 44, 61, 64). Test ids: TC-MP01-xx.

- [ ] Accountant role (code AC, desktop) appears in the role switcher and its navigation shows Accounts
- [ ] Chart of accounts lists the heads (Expenses, Income, Assets, Liabilities, Bank & Cash, Duties & Taxes, Sundry Debtors, Sundry Creditors) with seeded standard accounts (Cash, Bank, CGST/SGST/IGST input and output, RCM payable, Purchases, Sales, Scrap sales)
- [ ] Every Party appears as an account under Sundry Creditors (suppliers) or Sundry Debtors (customers, scrap buyers) without being copied; renaming a Party shows the new name
- [ ] An expense account can be added, searched by name or head, and deactivated (history kept, no longer pickable)
- [ ] A Journal voucher with any number of lines refuses to save unless debits equal credits
- [ ] A posted Journal voucher gets a number per plant, type and financial year (e.g. PLX/JV/2026-27/0001)
- [ ] The Account statement for any account and date range shows opening balance, each entry with its voucher link, running balance and closing balance, computed from postings (nothing stored)
- [ ] Accounts data is per plant: PLM never sees PLX accounts or vouchers
- [ ] Account master survives Fresh start; vouchers and postings don't
- [ ] Tests go through `api.accounts`; a page test covers the statement screen
