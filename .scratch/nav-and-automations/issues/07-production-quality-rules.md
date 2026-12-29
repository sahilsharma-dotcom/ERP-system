# 07: Production and quality rules

**What to build:** Four new Automation rules, each registered by its owning module, with area set, on by default, for both Plants:
- **Low yield shift** (`production.lowYield`, when a Shift log is posted). The Shift log's Yield is more than N points (default 3) below its Machine's target. Alerts Plant Head and Shift Supervisor.
- **Long downtime** (`production.longDowntime`, when a Shift log is posted). Total downtime is N minutes or more (default 60). Alerts Plant Head.
- **QC queue ageing** (`qc.queueAgeing`, scheduled). A Lot has waited for QC more than N hours (default 8). Alerts the QC Inspector, once per Lot.
- **Lot rejected** (`qc.lotRejected`, when QC decides). A Lot is rejected. Alerts Plant Head and Shift Supervisor.

The production alerts name the Machine, Shift and figures. Demo data includes an ageing QC Lot, and the demo guide gets a step showing a low-yield Shift log or a rejection raising its alert live. Spec stories 76–82, 89–90.

**Blocked by:** 04 Automations section (for the rule area field)

**Status:** ready-for-agent

- [ ] TC-NA07-01 Posting a Shift log below target by more than N points raises the low-yield alert; within N it doesn't
- [ ] TC-NA07-02 Posting a Shift log with downtime ≥ N minutes raises the downtime alert; below N it doesn't
- [ ] TC-NA07-03 A Lot waiting more than N hours for QC fires once; running again doesn't repeat it
- [ ] TC-NA07-04 Rejecting a Lot alerts Plant Head and Shift Supervisor; passing it doesn't
- [ ] TC-NA07-05 Rules switched off, or for another Plant, don't fire; settings change results
- [ ] TC-NA07-06 Demo data fires the QC ageing rule on run; the demo guide step exists
