# 01: Expandable sidebar groups

**What to build:** Every sidebar group except Overview becomes a section with a header button that opens and closes it. The group holding the current screen opens by itself, and the others stay as the user left them. A closed group shows the total of its items' badges. Open and closed choices are remembered per Role across reloads, Fresh start and Demo data, in a UI-preferences store kept apart from the domain database. Expand all and Collapse all controls; Collapse all keeps the current screen's group open. Headers are buttons that announce their expanded state, with a chevron and the group's icon. The animation is brief and skipped for users who prefer reduced motion. The mobile "More" sheet uses the same expandable groups and opens the current screen's group. Spec stories 1–18 and 38–40.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] TC-NA01-01 Each group except Overview renders as a header button with `aria-expanded`; Overview links are always visible
- [ ] TC-NA01-02 On first visit only the active route's group is expanded; a link in a collapsed group is not rendered
- [ ] TC-NA01-03 Clicking a header toggles it without changing the other groups; Enter and Space work
- [ ] TC-NA01-04 Navigating to a screen in a collapsed group opens that group
- [ ] TC-NA01-05 Open and closed state survives a remount and reload, and is kept per Role (switching Role shows that Role's layout)
- [ ] TC-NA01-06 Fresh start and reloading Demo data do not reset the layout
- [ ] TC-NA01-07 A collapsed group shows the sum of its entries' badges; no count when the sum is 0
- [ ] TC-NA01-08 Expand all opens every visible group; Collapse all closes all but the active group
- [ ] TC-NA01-09 Groups with no entries visible to the Role are not rendered (existing Role filtering unchanged, TC-S00-05 still passes)
- [ ] TC-NA01-10 The mobile "More" sheet uses the expandable groups with the active group open; the bottom bar's four quick links are unchanged
- [ ] TC-NA01-11 Headers announce the link count; the animation respects prefers-reduced-motion
- [ ] Existing tests that click sidebar links still pass, changed only where a test must open a group first
