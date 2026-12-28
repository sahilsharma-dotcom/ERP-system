# 06: Automatic postings from purchases

**What to build:** Without any extra entry, Purchase bills, Self-invoices (with RCM) and payments recorded on bills appear in the books: on the supplier's statement, the Purchases account and the GST input / RCM accounts. Each entry links back to its source document.

**Blocked by:** 01 (Accounts foundation)

**Status:** ready-for-agent

Spec: stories 34, 38–39, 43. Test ids: TC-MP06-xx.

- [ ] The Accounts module listens to the existing domain events; procurement and packaging gain no knowledge of accounts
- [ ] A supplier Purchase bill posts Dr Purchases + input GST, Cr supplier
- [ ] A Self-invoice under RCM posts the RCM liability and the matching input credit
- [ ] A payment recorded on a bill posts Dr supplier, Cr Cash or Bank by mode, and appears as a Payment voucher
- [ ] Each posting set carries its source document type, id and number; the statement row links to the bill
- [ ] Tested by driving the real procurement interfaces (create bill, record payment) and asserting the Account statement; no faked events
