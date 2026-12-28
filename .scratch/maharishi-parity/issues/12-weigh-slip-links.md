# 12: Weigh slip links, and the Scrap receipt creates a weigh slip (expand)

**What to build:** A weigh slip can be linked to a Gate pass and to one document (Scrap receipt, Dispatch, GRN, Scrap sale). The Scrap receipt's weighing step now also creates a linked weigh slip, so every scrap truck appears in the Weighbridge register. The Scrap receipt keeps its own gross/tare for now (expand step of expand–contract).

**Blocked by:** 11 (Weighbridge register)

**Status:** ready-for-agent

Spec: stories 55, 58 (partly). Test ids: TC-MP12-xx.

- [ ] A weigh slip can be linked to a Gate pass and to one document by type and id; the document's detail page shows its slip
- [ ] Weighing in the Scrap receipt flow creates a linked slip with the same gross, tare and net
- [ ] The existing Scrap receipt and weighbridge tests still pass unchanged
- [ ] A Dispatch can be linked to a slip from the register or the Dispatch page
