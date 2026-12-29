# 08: Inventory and sales rules

**What to build:** Two new Automation rules, each registered by its owning module, with area set, on by default, for both Plants:
- **Low stock** (`inventory.lowStock`, scheduled). An Item is in the red band. Alerts Store Keeper and Purchase Officer, at most once per Item per day.
- **Order due, not dispatched** (`sales.orderDueNotDispatched`, scheduled). A Sales order is due within N days (default 2), or overdue, and not fully dispatched. Alerts Sales / Dispatch and Plant Head, once per Sales order.

Demo data includes a red-band Item and a due Sales order. Spec stories 73–75, 83–84, 89.

**Blocked by:** 04 Automations section (for the rule area field)

**Status:** ready-for-agent

- [ ] TC-NA08-01 A red-band Item fires low stock to Store Keeper and Purchase Officer; same day again doesn't, next day does
- [ ] TC-NA08-02 A Sales order due within N days or overdue and not fully dispatched fires; fully dispatched or far off doesn't
- [ ] TC-NA08-03 Settings change results; off or other Plant doesn't fire
- [ ] TC-NA08-04 Demo data fires both rules on run
