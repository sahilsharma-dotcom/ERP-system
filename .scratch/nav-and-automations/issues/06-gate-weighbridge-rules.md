# 06: Gate and weighbridge rules

**What to build:** Three new Automation rules, each registered by its owning module, with area set, on by default, for both Plants:
- **Truck inside too long** (`gate.truckInsideTooLong`, scheduled). A Gate pass is IN with no OUT for more than N hours (default 4, min 1). Alerts Gate Security and Plant Head, once per Gate pass.
- **Returnable overdue** (`gate.returnableOverdue`, scheduled). A Returnable gate pass is past its expected return date and not back. Alerts Gate Security and Plant Head, with a mock outbox message, once per pass.
- **Tare waiting** (`weighbridge.tareWaiting`, scheduled). A Weigh slip has its gross weight but no tare for more than N minutes (default 60, min 1). Alerts the Weighbridge Operator, once per slip.

Demo data gets one situation for each, so "Run automations now" fires all three. Messages name the vehicle and the document number. Spec stories 67–72, 89.

**Blocked by:** 04 Automations section (for the rule area field)

**Status:** ready-for-agent

- [ ] TC-NA06-01 Each rule fires when its condition holds and links its document
- [ ] TC-NA06-02 Each rule doesn't fire below its threshold, and a changed setting changes the result
- [ ] TC-NA06-03 Running again doesn't fire again for the same document
- [ ] TC-NA06-04 A rule switched off, or for another Plant, doesn't fire
- [ ] TC-NA06-05 The right Roles get the bell alert; the returnable rule writes an outbox message
- [ ] TC-NA06-06 On Demo data, running automations fires all three rules at least once
