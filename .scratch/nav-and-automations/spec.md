# Spec: Expandable sidebar and a dedicated Automations section

Status: ready-for-agent

## Problem Statement

The sidebar shows every group fully open at once: Overview, Gate & Weighbridge, Procurement, Production, Quality, Inventory, Sales & Dispatch, Approvals, Accounts, Reports and Masters. A Plant Head sees more than fifty links in one long scroll, and Accounts alone has about fifteen. Nothing can be folded away, so finding a screen means scrolling and scanning. The group labels are plain text, and the badge counts (pending approvals, for example) are lost among everything else. Next to the client's current ERP, the sidebar looks cluttered rather than calm.

Automations are the prototype's main argument against Maharishi, yet they sit as a single page tucked at the bottom of the Approvals group. That page crams rules, the automation log and the message outbox into three tabs. There are only seven automation rules, and most are about money and the weighbridge. The shop floor (gate, QC, production, stores, sales) gets almost nothing done for it automatically. A Plant Head watching the demo does not see automation as a central part of the system.

## Solution

**An expandable sidebar.**
- Each group becomes a section that opens and closes from a header button. The group holding the current screen opens by itself.
- A closed group still shows the total of its items' badges, so nothing urgent hides.
- Each Role's open and closed choices are remembered between visits.
- Expand all / Collapse all controls, and a "Find a screen" box that filters links across every group.
- Large groups get sub-sections. Accounts splits into Entry, Books, GST and Setup.
- A slim icon-only rail mode shows each group as an icon and opens its links in a flyout.
- The mobile "More" sheet uses the same expandable groups.

**A dedicated Automations section.**
- Automations becomes its own sidebar group with separate screens:
  - **Overview**: headline numbers, recent firings, "Run automations now".
  - **Rules**: grouped by area and filterable; each rule has a detail view.
  - **Automation log**
  - **Message outbox**
  - **Alert history**
- Eleven new **Automation rules** cover the shop floor and collections, each owned by its module and each with a setting the Plant Head can change. Truck inside too long, Returnable overdue and Tare waiting send their alerts to both the Gate Security and the Plant Head.

  | Area | Rule | When it fires | Who is alerted |
  |---|---|---|---|
  | Gate | Truck inside too long | A Gate pass is IN with no OUT for more than N hours | Gate Security, Plant Head |
  | Gate | Returnable overdue | A Returnable gate pass has passed its expected return date | Gate Security, Plant Head |
  | Weighbridge | Tare waiting | A Weigh slip has its gross weight but no tare for more than N minutes | Weighbridge Operator |
  | Inventory | Low stock | An Item has fallen into the red band | Store Keeper, Purchase Officer |
  | Quality | QC queue ageing | A Lot has waited for QC for more than N hours | QC Inspector |
  | Quality | Lot rejected | A Lot is rejected at QC | Plant Head, Shift Supervisor |
  | Production | Low yield shift | A posted Shift log's Yield is more than N points below its Machine's target | Plant Head, Shift Supervisor |
  | Production | Long downtime | A posted Shift log records N or more minutes of downtime | Plant Head |
  | Sales | Order due, not dispatched | A Sales order is due within N days, or overdue, and not fully dispatched | Sales / Dispatch, Plant Head |
  | Accounts | Invoice overdue | A Tax invoice is still unpaid past the Customer's payment terms | Accountant; a mock reminder goes to the outbox |
  | Accounts | GST checklist reminder | From day N of the month, last month's GST checklist still has open checks | Accountant |

## User Stories

### Sidebar: expandable groups

1. As any user, I want each sidebar group to open and close from its header, so that I see only the areas I'm working in.
2. As any user, I want the group holding my current screen to open by itself, so that I always see where I am.
3. As any user, I want opening one group to leave the others as they were, so that I can keep two areas side by side.
4. As any user, I want a chevron on each group header that turns when the group opens, so that I can tell open from closed at a glance.
5. As any user, I want each group header to carry the group's icon, so that the sidebar is quick to scan.
6. As any user, I want a closed group to show the total of its items' badge counts, so that pending work never hides inside a folded group.
7. As any user, I want a closed group with no badges to show no count, so that the header stays quiet when nothing is waiting.
8. As any user, I want Overview (Dashboard) always visible without a header, so that home is one click away.
9. As any user, I want my open and closed groups remembered the next time I visit, so that I don't have to set up the sidebar again.
10. As a user switching Role in the demo, I want each Role to keep its own open and closed groups, so that the Accountant's layout doesn't overwrite the Gate Security's.
11. As any user, I want my sidebar layout to survive a Fresh start or reloading Demo data, so that resetting data doesn't reset my workspace.
12. As any user, I want an Expand all control, so that I can see every screen at once when exploring.
13. As any user, I want a Collapse all control that still keeps my current screen's group open, so that I can tidy the sidebar in one click.
14. As a keyboard user, I want group headers to be real buttons I can toggle with Enter or Space, so that I can work the sidebar without a mouse.
15. As a screen-reader user, I want each header to announce whether it is expanded and how many links it holds, so that I know what opening it will reveal.
16. As any user, I want groups my Role can't use to stay hidden, so that I never open an empty group.
17. As any user, I want opening and closing to animate briefly, so that the sidebar feels smooth rather than jumpy.
18. As a user who prefers reduced motion, I want the animation dropped, so that the sidebar respects my system setting.

### Sidebar: sub-sections and finding a screen

19. As an Accountant, I want Accounts split into Entry, Books, GST and Setup sub-sections, so that fifteen links read as four short lists.
20. As an Accountant, I want Direct expense, Vouchers, Receipt, Payment, Payment run and Recurring vouchers under Entry, so that everything I key in is together.
21. As an Accountant, I want Chart of accounts, Account statement, Day book, Cost centres and the cost-centre summary under Books, so that everything I read is together.
22. As an Accountant, I want GST input, RCM and the GST checklist under GST, so that the monthly return work is in one place.
23. As any user, I want sub-section labels to be quiet headings inside an open group rather than more folding levels, so that I never click twice to reach a screen.
24. As a module author, I want to give a sidebar entry an optional sub-section label when I register it, so that any group can be split later without changing the sidebar.
25. As any user, I want a "Find a screen" box at the top of the sidebar, so that I can jump to a screen by typing part of its name.
26. As any user, I want matching links shown in their groups, with those groups opened while I type, so that I can see where each match lives.
27. As any user, I want groups with no matches hidden while I type, so that the result list is short.
28. As any user, I want a "No screens match" message when nothing matches, so that I know the search worked.
29. As any user, I want clearing the box, or pressing Escape, to bring back my remembered layout, so that searching doesn't disturb my choices.
30. As a keyboard user, I want Enter in the find box to open the first match, so that I can navigate without touching the mouse.
31. As any user, I want the find box to search only screens my Role can open, so that it never offers a screen I'm not allowed to use.

### Sidebar: icon rail

32. As any user on a small laptop, I want to shrink the sidebar to a slim icon rail, so that tables get more width.
33. As any user, I want the rail to show one icon per group, with the total badge count as a dot or number, so that I still see pending work.
34. As any user, I want hovering or focusing a group icon in the rail to open a flyout listing that group's links, so that I can still reach any screen in two moves.
35. As any user, I want the group holding my current screen highlighted in the rail, so that I know where I am.
36. As any user, I want my choice of full sidebar or rail remembered, so that the layout stays as I left it.
37. As a keyboard user, I want the flyout reachable and closable with the keyboard (Escape closes it), so that the rail stays accessible.

### Sidebar: mobile

38. As a mobile user, I want the bottom bar to keep its four quick links, so that my daily screens stay one tap away.
39. As a mobile user, I want the "More" sheet to use the same expandable groups as the desktop sidebar, so that the long list is manageable on a phone.
40. As a mobile user, I want the "More" sheet to open my current screen's group, so that I can find nearby screens quickly.

### Automations: a section of its own

41. As any user, I want Automations as its own sidebar group rather than an item under Approvals, so that automation is clearly a main part of the system.
42. As any user, I want the Automations group to list Overview, Rules, Automation log, Message outbox and Alert history, so that each view has its own screen.
43. As any user who bookmarked the old Automations page, I want its address to still work and land on the Overview, so that old links don't break.
44. As any user, I want the Automations screens to follow the same Role rules as today (everyone can view; only the Plant Head can change rules), so that nothing becomes editable by accident.

### Automations: overview

45. As a Plant Head, I want headline tiles (rules on, firings today, open alerts, messages waiting in the outbox), so that I can see at a glance how much the system is doing for me.
46. As a Plant Head, I want a feed of recent firings with the rule, the message and a link to the document, so that I can act straight from the overview.
47. As a Plant Head, I want firings broken down by area (Gate, Weighbridge, Inventory, Quality, Production, Sales, Accounts, Approvals), so that I can see where the system is busiest.
48. As a Plant Head, I want "Run automations now" on the overview, so that during a demo I can make the scheduled rules sweep at once and show the result.
49. As a Plant Head, I want running automations to report how many rules fired and how many new alerts and messages they produced, so that I can see what the sweep did.
50. As a user other than the Plant Head, I want the overview to be read only, without the run button, so that only the Plant Head controls the sweep.

### Automations: rules

51. As any user, I want rules grouped under their area, so that I can find the gate rules without reading the accounts ones.
52. As any user, I want to filter rules by area, by trigger (on a schedule, or when something happens) and by on/off, so that I can narrow a long list.
53. As any user, I want to search rules by name, so that I can find one rule fast.
54. As any user, I want each rule row to show its name, a one-line description, its trigger, on/off, last run and how often it has fired, so that I can judge each rule without opening it.
55. As any user, I want rules that don't apply to my Plant hidden or marked "not for this plant", so that I'm not confused by rules that never fire here.
56. As any user, I want to open a rule's detail view showing its full description, its trigger in plain words, its settings and its recent firings, so that I understand exactly what it does.
57. As a Plant Head, I want to switch a rule on or off for my Plant from the list or the detail view, so that I control what runs.
58. As a Plant Head, I want to change a rule's settings (hours, minutes, days, points) with the unit shown and a minimum enforced, so that I can tune it to how my plant works.
59. As a Plant Head, I want a change to a setting to take effect on the next run, so that tuning is immediate.
60. As a user other than the Plant Head, I want switches and settings shown but disabled, so that I can see the configuration without changing it.

### Automations: log, outbox, alerts

61. As any user, I want the Automation log filtered by rule, by area and by date, so that I can trace what happened on a given day.
62. As any user, I want each log line to link to the document it is about (Gate pass, Weigh slip, Lot, Shift log, Sales order, Tax invoice), so that I can check it in one click.
63. As any user, I want the Message outbox filterable by rule and by recipient Role, so that I can see what the system would have sent to whom.
64. As any user, I want an Alert history listing every alert the rules raised, with who it went to, when, and whether it has been read, so that past alerts don't disappear once the bell is cleared.
65. As any user, I want Alert history filtered to my own Role by default, with the Plant Head able to see all Roles, so that each person sees their own trail.
66. As any user, I want to mark alerts read from Alert history, so that the bell and the history agree.

### New rules: gate and weighbridge

67. As a Gate Security, I want an alert when a truck has been inside more than N hours (default 4) without going OUT, so that trucks don't sit forgotten in the yard.
68. As a Plant Head, I want the same long-stay alert, so that I can chase a truck that is holding up the gate.
69. As a Gate Security, I want an alert when a Returnable gate pass passes its expected return date without coming back, so that the plant's moulds, drums and tools come home.
70. As a Plant Head, I want the overdue-returnable alert to also send a mock outbox message, so that I can see the reminder the party would get.
71. As a Weighbridge Operator, I want an alert when a Weigh slip has its gross weight but no tare for more than N minutes (default 60), so that a truck isn't left half-weighed.
72. As a Weighbridge Operator, I want each of these alerts fired once per Gate pass or Weigh slip, so that running automations again doesn't repeat it.

### New rules: inventory and quality

73. As a Store Keeper, I want an alert when an Item falls into the red band, so that I know before it runs out.
74. As a Purchase Officer, I want the same low-stock alert, so that I can raise a Purchase order in time.
75. As a Store Keeper, I want the low-stock alert repeated at most once a day per Item, so that I'm reminded without being flooded.
76. As a QC Inspector, I want an alert when a Lot has waited for QC more than N hours (default 8), so that the queue doesn't stall production or dispatch.
77. As a Plant Head, I want an alert the moment a Lot is rejected at QC, so that I can decide on Rework quickly.
78. As a Shift Supervisor, I want the same rejection alert, so that the line knows its output failed.

### New rules: production

79. As a Plant Head, I want an alert when a posted Shift log's Yield is more than N points (default 3) below its Machine's target, so that I can look into the loss the same day.
80. As a Shift Supervisor, I want the low-yield alert too, so that the next shift can correct the line.
81. As a Plant Head, I want an alert when a Shift log records N or more minutes of downtime (default 60), so that long stoppages get attention.
82. As a Plant Head, I want these production alerts to name the Machine, the Shift and the figures, so that I don't have to open the Shift log to know what happened.

### New rules: sales and accounts

83. As a Sales / Dispatch user, I want an alert when a Sales order is due within N days (default 2), or overdue, and not fully dispatched, so that customer dates aren't missed.
84. As a Plant Head, I want the same due-order alert, so that I can push production for late orders.
85. As an Accountant, I want an alert when a Tax invoice is still unpaid after the Customer's payment terms (or N days, default 30, when the Customer has none), so that I chase collections on time.
86. As an Accountant, I want a mock payment reminder to the Customer in the outbox for each overdue Tax invoice, so that the demo shows the reminder the system would send.
87. As an Accountant, I want an alert from day N of the month (default 8) while last month's GST checklist still has open checks, so that the return isn't filed late.
88. As an Accountant, I want the GST reminder fired once per month, so that it nudges without nagging.

### Demo data

89. As a demo presenter, I want the Demo data to include at least one situation for every new scheduled rule (a long-staying truck, an overdue returnable, a half-weighed slip, a red-band Item, an ageing QC Lot, a due Sales order, an overdue Tax invoice, an open GST checklist), so that "Run automations now" shows each new rule working.
90. As a demo presenter, I want a guided step where posting a low-yield Shift log, or rejecting a Lot, immediately raises its alert, so that I can show event rules live.
91. As a demo presenter, I want the existing seven rules to keep behaving exactly as before, so that nothing already shown breaks.

## Implementation Decisions

**Sidebar**
- The nav registry stays the single source of entries and keeps filtering by Role and Plant through the route registry. Sorting does not change. The one change to a nav entry is an optional sub-section label.
- The registry or shell exposes the group to icon mapping. Group order and labels are unchanged except for the new Automations group.
- Open and closed state lives in a small UI-preferences store, kept apart from the domain database. It is keyed by Role and holds:
  - which groups are open
  - whether rail mode is on

  Fresh start and Demo data never touch it.
- The rule for which groups are open: the remembered open set, plus the active route's group (always). On first visit the remembered set is empty, so only the active group opens.
- Collapse all empties the remembered set; the active group stays open.
- The find box is temporary state on top of that rule. While it holds text, the groups with matches are open and everything else is hidden. Clearing it restores the remembered state.
- A closed group's badge is the sum of its visible entries' badges. Badges are loaded the same way they are today, so a closed group still needs them all.
- Each group header is a button with an expanded/collapsed state that controls the group's list of links.
- Links keep their current names, so existing tests that find links by name inside the sidebar keep working. A link inside a closed group is not rendered.
- Rail mode renders group icons whose flyouts reuse the same entry list. The mobile "More" sheet reuses the same expandable group.
- Accounts entries are tagged with sub-sections:
  - Entry: direct expense, vouchers, receipt, payment, payment run, recurring vouchers
  - Books: chart of accounts, statement, day book, cost centres, cost-centre summary
  - GST: GST input, RCM, GST checklist
  - Setup: settings

  Other groups stay flat unless they pass about eight entries.

**Automations section**
- A new nav group, Automations, comes after Approvals. Its entries are Overview, Rules, Automation log, Message outbox and Alert history, each its own route under the existing Automations path.
- The existing Automations path becomes the Overview, and the old tabbed page goes away. The Automations entry leaves the Approvals group.
- Automation rules gain an **area** field with these values:
  - gate
  - weighbridge
  - procurement
  - production
  - quality
  - inventory
  - sales
  - accounts
  - approvals

  It is required for new rules, and the existing seven are tagged too: approval reminders under approvals, the weighbridge pair under weighbridge, payment due and morning summary under accounts and approvals as fits, recurring vouchers under accounts, payment hold under procurement.
- The automations API gains:
  - Overview figures: rules on, firings today, open alerts, outbox waiting, firings by area.
  - A per-rule view: recent firings.
  - Alert history: alerts across Roles, with read state and the Role filter applied in the API.
  - Log and outbox filters: rule, area, date and recipient.

  Screens go only through the API, as today.
- "Run automations now" keeps its current behaviour. It also returns a count of firings and of new alerts and messages, which the Overview shows.

**New rules**
- Each rule is registered by the module that owns its data, through the existing rule registry, and gets a stable dotted id:
  - gate: `gate.truckInsideTooLong`, `gate.returnableOverdue`
  - weighbridge: `weighbridge.tareWaiting`
  - inventory: `inventory.lowStock`
  - QC: `qc.queueAgeing`, `qc.lotRejected`
  - production: `production.lowYield`, `production.longDowntime`
  - sales: `sales.orderDueNotDispatched`
  - accounts: `accounts.invoiceOverdue`, `accounts.gstChecklistReminder`
- Each scheduled rule reads its data through its own module's queries. There is no new query interface for automations.
- Event rules listen to existing domain events: Lot rejected to the QC decision event, and the two production rules to the shift-log-posted event. No new events are needed.
- Firing keys set how often a rule repeats:
  - once per document: Gate pass, Returnable gate pass, Weigh slip, QC Lot, Sales order, Tax invoice, Shift log
  - once per Item per day: low stock
  - once per month: the GST reminder
- Settings and their defaults:

  | Setting | Default |
  |---|---|
  | Long-stay hours | 4 |
  | Tare-wait minutes | 60 |
  | QC-wait hours | 8 |
  | Yield shortfall points | 3 |
  | Downtime minutes | 60 |
  | Sales order look-ahead days | 2 |
  | Default payment terms days | 30 |
  | GST reminder start day | 8 |

  Each setting has a minimum of 1, except the GST start day, which runs from 1 to 28.
- Every new rule is on by default and applies to both Plants. Where a Plant has no matching data, the rule simply never fires there.
- "Invoice overdue" uses the receivables balance the Accounts slice already provides. It skips cancelled Tax invoices and ones that are fully paid.
- The work builds on the review-fix branch once that branch is merged into the integration branch, because that branch changes the tasks, payment-hold, weighbridge and accounts code.

## Testing Decisions

- Tests check behaviour users or callers can see, not internals:
  - for the sidebar, what is rendered and announced
  - for rules, what lands in the log, the bell and the outbox
- **The rendered app shell** is the sidebar's seam. Render the app as a Role, then query the sidebar by its buttons with their expanded state, its links and its search box. Prior art: the shell tests that switch Role and check which sidebar links are left.
- These tests cover:
  - auto-open of the active group
  - toggling
  - persistence across a remount
  - each Role keeping its own state
  - closed-group badge totals
  - expand all and collapse all
  - finding and Escape
  - Accounts sub-sections
  - rail mode with keyboard flyouts
  - the mobile "More" sheet
- **The automations API** is the rules' seam. Load Demo data, or the small test fixture, move the clock, call run or fire the domain event, then check the log, alerts and outbox. Prior art: the automations engine tests, and the weighbridge and tasks rule tests.
- Each new rule gets tests for:
  - firing when its condition holds
  - not firing below the threshold
  - firing only once when run again
  - respecting on/off and Plant
  - its setting changing the result
- **The routed Automations screens**, rendered with RTL, check:
  - overview tiles and the run summary
  - grouping and filters on Rules
  - read-only for other Roles
  - rule detail
  - log and outbox filters
  - Alert history read state
  - the old path landing on the Overview

  Prior art: the current Automations page test.
- The existing Playwright happy path gets one extra step: open the Automations group, run automations, and see a new-rule firing.

## Out of Scope

- AI features, and rules that learn their own thresholds.
- A rule builder where users design their own rules. Rules stay in code, registered by modules.
- Real delivery of messages (WhatsApp, SMS, email). The outbox stays mocked.
- Escalation chains, such as re-alerting a different Role if nobody acts.
- Reordering sidebar groups or pinning favourite screens.
- Dark mode, and changes to the top bar.
- Sensor-driven ideas from the innovation note (belt scales, loom monitoring, run/stop signals).

## Further Notes

- The glossary already defines Automation rule, Hold and the Roles. "Alert history" and "area" are new UI words, not domain terms, and need no glossary entry.
- The parity spec's existing automation stories (Automations page, automation log, "Run automations now") are kept. This spec spreads them across separate screens rather than replacing them.
- Rule ids are dotted by module so the log and filters can group them without a lookup table.
