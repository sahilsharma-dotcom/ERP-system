# 20: Weigh slip auto-link and unusual tare alert

**What to build:** A new weigh slip links itself to the open Gate pass with the same vehicle number. When a vehicle's tare differs from its average over past visits by more than a set % (default 2%), an unusual tare alert appears on the slip, in the bell and in the automation log.

**Blocked by:** 12 (Weigh slip links), 16 (Automations foundation)

**Status:** ready-for-agent

Spec: stories 80–81. Test ids: TC-MP20-xx.

- [ ] Auto-link happens only when exactly one open Gate pass matches the vehicle number; otherwise the operator picks one
- [ ] The tare alert needs at least 3 past visits; the threshold is a plant setting
- [ ] Both are event rules that can be switched off and are logged
- [ ] Number plates are compared ignoring spaces and case
