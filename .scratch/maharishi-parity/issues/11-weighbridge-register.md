# 11: Weighbridge register

**What to build:** A Weighbridge Operator opens a register listing every weigh slip at their plant for the day, starts a weighment for any vehicle with a purpose (Scrap inward, RM inward, Sales dispatch, Scrap sale, Empty/Other), captures the first and later the second weight (simulated capture as today), and prints a weigh slip. A third-party weighing can carry a fee.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Spec: stories 50–54, 56–57. Test ids: TC-MP11-xx.

- [ ] Weigh slip numbering uses a new WS document type per plant and financial year
- [ ] Gross is the higher of the two weights and tare the lower, so inward and outward trucks both work
- [ ] Weights outside the allowed range are refused with the existing validation message
- [ ] A slip with only the first weight shows as Open in the register
- [ ] The printed slip shows slip no, vehicle, party, purpose, gross, tare, net, both times and operator
- [ ] An Empty/Other slip can record a fee
- [ ] The Weighbridge Operator and Plant Head see the register in navigation; it's per plant and cleared by Fresh start
- [ ] Tested through `api.weighbridge` and a page test
