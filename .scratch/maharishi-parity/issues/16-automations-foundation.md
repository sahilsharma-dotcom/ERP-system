# 16: Automations foundation, with approval reminders as the first rule

**What to build:** A Plant Head opens an Automations page listing every rule for the plant with an on/off switch, last run and fire count, an automation log of every action taken, and a message outbox (phone-style list, each message badged "Demo: WhatsApp not sent"). The first rule: approvals pending longer than 4 hours send the Plant Head a reminder (bell + outbox), and those pending over 24 hours are flagged overdue on the dashboard. "Run automations now" triggers the sweep on demand.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Spec: stories 73–75, 83, 85. Test ids: TC-MP16-xx.

- [ ] Rules are registered like approval types: id, title, the settings they read, a trigger (domain event or schedule) and an action
- [ ] Time-based rules run in an idempotent sweep `run(now)` on login, every minute while the app is open, and on "Run automations now"
- [ ] Each firing is keyed by rule + subject + period; running the sweep twice acts once (test)
- [ ] A switched-off rule does nothing (test); switches live in plant settings
- [ ] Event-based rules run inside the triggering transaction; a failing rule logs the failure and never blocks the user's save
- [ ] Reminder after 4 hours and overdue flag after 24 hours, both thresholds editable
- [ ] The automation log and outbox are cleared by Fresh start; rule switches are kept
- [ ] Tests go through `api.automations` with an explicit `now`; no real timers
