# 03: Sidebar icon rail

**What to build:** A toggle shrinks the sidebar to a slim rail with one icon per group. Each icon carries the group's badge total as a dot or number, and the group holding the current screen is highlighted. Hovering or focusing an icon opens a flyout listing that group's links, reusing the same entry list (and sub-section headings when ticket 02 has landed). Escape closes the flyout and returns focus to the icon. The rail choice is remembered per Role in the UI-preferences store. Spec stories 32–37.

**Blocked by:** 01 Expandable sidebar groups

**Status:** ready-for-agent

- [ ] TC-NA03-01 A collapse control switches the sidebar to rail mode and back; the main content gains the width
- [ ] TC-NA03-02 Rail shows one labelled icon button per visible group, with the active group highlighted
- [ ] TC-NA03-03 A group icon shows its badge total when above 0
- [ ] TC-NA03-04 Hover or keyboard focus or activation opens a flyout with that group's links; clicking a link navigates
- [ ] TC-NA03-05 Escape closes the flyout and returns focus to the icon
- [ ] TC-NA03-06 Rail mode is remembered across remounts, per Role
