# 10: End-to-end check

**What to build:** The Playwright happy path gains a part:
1. Collapse and expand a sidebar group.
2. Find a screen by typing.
3. Open the Automations group and its Overview.
4. Run automations as the Plant Head, and see a firing from one of the new rules in the recent feed and in the Automation log.

The seven existing rules keep their existing behaviour. Spec story 91 and the Testing Decisions.

**Blocked by:** 02, 03, 05, 06, 07, 08, 09

**Status:** ready-for-agent

- [ ] The new journey steps pass in Chromium
- [ ] The full vitest suite, tsc and lint pass on the integration branch
