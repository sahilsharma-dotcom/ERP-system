# 15: Weighbridge summary, Demo data and search

**What to build:** A Plant Head sees a weighbridge summary (trucks and net MT by purpose, per day). Demo data has weigh slips consistent with existing Scrap receipts and Dispatches, plus a few third-party weighings. Search finds slips by slip no or vehicle no.

**Blocked by:** 12 (Weigh slip links)

**Status:** ready-for-agent

Spec: stories 60, 62, 65. Test ids: TC-MP15-xx.

- [ ] The summary for a date range shows trucks and net MT per purpose per day, with drill-down to slips
- [ ] Every demo Scrap receipt and Dispatch has a linked slip whose net matches
- [ ] Global search finds slips by slip no or vehicle no
- [ ] Fresh start shows an empty register that works
