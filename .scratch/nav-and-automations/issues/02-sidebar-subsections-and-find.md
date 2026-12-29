# 02: Sidebar sub-sections and "Find a screen"

**What to build:** Nav entries can carry an optional sub-section label, shown as a quiet heading inside an open group, not another folding level. Accounts is tagged Entry (direct expense, vouchers, receipt, payment, payment run, recurring vouchers), Books (chart of accounts, account statement, day book, cost centres, cost-centre summary), GST (GST input, RCM, GST checklist) and Setup (settings). A "Find a screen" box at the top of the sidebar filters, while it holds text, the links the Role can open across all groups. Groups with matches open; groups without are hidden; "No screens match" shows when nothing matches. Escape or clearing the box restores the remembered layout. Enter opens the first match. Spec stories 19–31.

**Blocked by:** 01 Expandable sidebar groups

**Status:** ready-for-agent

- [ ] TC-NA02-01 An open Accounts group shows the Entry, Books, GST and Setup headings with the right links under each
- [ ] TC-NA02-02 Entries without a sub-section render as before (other groups are flat)
- [ ] TC-NA02-03 Typing in "Find a screen" shows only matching links, in their groups, and opens those groups
- [ ] TC-NA02-04 Groups without matches are hidden; "No screens match" when there are none
- [ ] TC-NA02-05 Escape or clearing the box restores the remembered open and closed state, which searching never changes
- [ ] TC-NA02-06 Enter navigates to the first match
- [ ] TC-NA02-07 Only links the current Role can open are searched
