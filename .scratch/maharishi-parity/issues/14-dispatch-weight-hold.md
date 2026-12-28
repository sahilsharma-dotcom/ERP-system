# 14: Weight hold on Dispatch

**What to build:** When a Dispatch's linked weigh-slip net weight differs from its invoiced weight by more than the tolerance (default 0.5%, a plant setting), its Gate pass goes on weight hold and can't be marked OUT. The Plant Head releases the hold with a reason, or sends the Dispatch back for reloading, from the approvals inbox.

**Blocked by:** 12 (Weigh slip links)

**Status:** ready-for-agent

Spec: stories 59, 70–71. Test ids: TC-MP14-xx.

- [ ] A weight hold is a new approval type; the Gate pass checks "is this on hold?" through the approvals interface (no copied status field)
- [ ] Both mark-OUT paths (gate and sales) refuse a held Gate pass
- [ ] Release with a reason lets the Gate pass go OUT; "reload" returns the Dispatch for a new weighing
- [ ] Within tolerance, no hold is raised
- [ ] The Dispatch page shows loaded net vs invoiced weight and the difference
