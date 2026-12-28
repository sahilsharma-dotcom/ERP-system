# 13: Scrap receipt reads net weight from its weigh slip (contract)

**What to build:** The Scrap receipt's net weight comes only from its linked weigh slip. Its own gross/tare fields are removed, so the weight has one source.

**Blocked by:** 12 (Weigh slip links)

**Status:** ready-for-agent

Spec: story 58. Test ids: TC-MP13-xx.

- [ ] Sorting, deductions, rate, PO/GRN and Self-invoice all read net weight from the slip
- [ ] No Scrap receipt field holds gross or tare any more; Demo data and seeds create slips instead
- [ ] Existing procurement tests are updated to the new source and all pass
- [ ] Reports and dashboard tonnage figures are unchanged for the same Demo data
