# 05: Automations Overview, rule detail and Alert history

**What to build:** The Overview screen shows tiles (rules on, firings today, open alerts, outbox waiting), a recent-firings feed linking to documents, and firings by area. For the Plant Head it also has "Run automations now", which reports how many rules fired and how many new alerts and messages they produced. A rule detail view shows the full description, the trigger in plain words, settings (editable by the Plant Head) and recent firings of that rule. A new Alert history screen in the Automations group lists every alert the rules raised: recipient Role, time and read state. It shows the user's own Role by default; the Plant Head can pick any Role. Marking alerts read there keeps the bell in step. All data comes through the automations API. Spec stories 45–50, 56, 64–66.

**Blocked by:** 04 Automations section

**Status:** ready-for-agent

- [ ] TC-NA05-01 Overview tiles show correct counts on Demo data
- [ ] TC-NA05-02 Recent firings feed links to subject documents; firings by area adds up to firings shown
- [ ] TC-NA05-03 Plant Head's "Run automations now" shows a summary of firings, alerts and messages; other Roles have no button
- [ ] TC-NA05-04 Rule detail shows description, trigger, settings and that rule's recent firings; editable only by Plant Head
- [ ] TC-NA05-05 Alert history lists alerts with Role, time and read state; defaults to own Role; Plant Head can see all Roles
- [ ] TC-NA05-06 Marking read in Alert history updates the bell count
