# 04: Automations section: own group, Rules, Log and Outbox screens

**What to build:** Automations becomes its own sidebar group after Approvals, and the Automations entry leaves Approvals. The single tabbed page is replaced by separate routed screens: Rules, Automation log and Message outbox, plus a placeholder Overview at the existing Automations path, which ticket 05 fills in. Automation rules gain a required **area** (gate, weighbridge, procurement, production, quality, inventory, sales, accounts, approvals), and the existing seven rules are tagged. Rules are grouped by area, with filters for area, trigger kind and on/off, plus search by name. Rules for another Plant are marked "not for this plant". The log filters by rule, area and date, and links to the subject document. The outbox filters by rule and recipient Role. Plant Head can edit; everyone else sees disabled controls. Spec stories 41–44, 51–55, 57–63.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] TC-NA04-01 Sidebar has an Automations group listing Overview, Rules, Automation log, Message outbox; Approvals no longer lists Automations
- [ ] TC-NA04-02 The old Automations address still loads (lands on Overview)
- [ ] TC-NA04-03 Every registered rule has an area; the Rules screen groups rules under area headings
- [ ] TC-NA04-04 Area, trigger and on/off filters plus name search narrow the list
- [ ] TC-NA04-05 Rule rows show name, description, trigger, switch, last run and fired count; rules for another Plant are marked
- [ ] TC-NA04-06 Plant Head can toggle and edit settings (with unit and minimum enforced); other Roles see them disabled
- [ ] TC-NA04-07 Automation log filters by rule, area and date; each line links to its document
- [ ] TC-NA04-08 Message outbox filters by rule and recipient Role
- [ ] Existing automations tests keep passing (moved to the new screens where needed)
