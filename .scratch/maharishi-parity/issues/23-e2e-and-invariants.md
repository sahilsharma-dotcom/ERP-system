# 23: End-to-end happy path and books invariant

**What to build:** One Playwright journey proves the new areas work together: book a hotel expense over the threshold as Accountant, approve it as Plant Head, see it on the party statement and the GST input register; weigh a dispatch truck short, see the weight hold, release it, mark the Gate pass OUT. A whole-system test checks that debits equal credits for each plant across Demo data after the journey.

**Blocked by:** 10 (Accounts Demo data), 15 (Weighbridge summary and Demo data)

**Status:** ready-for-agent

Spec: Testing Decisions. Test ids: TC-MP23-xx.

- [ ] The Playwright journey passes in Chromium against Demo data
- [ ] The books invariant test passes for PLX and PLM
- [ ] The full vitest suite, tsc and eslint are clean
- [ ] GLOSSARY.md has the new terms: Account, Account head, Voucher, Direct expense, Posting, Cost centre, Weigh slip (sharpened), Debit note, Credit note, Hold, Automation rule
