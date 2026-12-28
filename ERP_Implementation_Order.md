# Pashupati ERP Prototype: Implementation Order

**Stories:** [ERP_User_Stories.md](ERP_User_Stories.md) · **Scope:** [ERP_Prototype_Scope.md](ERP_Prototype_Scope.md)
**Purpose:** this file sets the exact order in which the 57 stories are built, and which ones can run at the same time.

---

## 1. How the order was decided

1. **Dependencies first.** No story starts before the stories it depends on are Done.
2. **Critical path first.** The scrap flow S-10 → S-16 is the longest chain and the heart of the demo, so it starts as early as possible and gets the strongest agent.
3. **Demo value next.** Each phase ends in a milestone that can be shown to the client on its own.
4. **P1 before P2 before P3** within each phase, as long as dependencies allow.
5. **Unblockers early.** Stories that many others need (S-01, S-90, S-40, S-21, S-70, S-80) are pulled forward.

**Rule for agents:** pick the **lowest sequence number** in Section 3 whose dependencies are all Done and which nobody else has claimed.

---

## 2. Phases and Parallel Lanes

Effort is in agent-days: **S** = 0.5, **M** = 1, **L** = 2.

### Phase 0: Foundation (serial). About 2.5 days.

| Order | Story | Size | Notes |
|---|---|---|---|
| 1 | S-00 Walking skeleton | M | Everything waits on this |
| 2 | S-01 Domain contracts, UI kit, stock ledger | M | Everything waits on this |
| 3 | S-B1 Branding + theming | S | Can run alongside S-01 (needs only S-00). Uses a placeholder logo |

**Exit:** the app runs, you can pick a plant, switch roles, reset data, and the shared types, components and `postStockMovement` exist.

---

### Phase 1: R1 "Scrap to Stock". About 7 days (set by Lane A).

| Lane | Agent focus | Stories in order |
|---|---|---|
| **A: Procurement (critical path)** | Strongest agent | S-10 → S-11 → S-12 → S-13 → S-14 → S-15 → S-16 |
| **B: Approvals + lists** | | S-90 (must be Done before S-15 starts) → S-18 |
| **C: Production + QC** | | S-20 → S-21 → S-22 → S-30 |
| **D: Inventory + dashboard** | | S-40 → S-50 → S-51 → S-53 *(S-50 waits for S-21; S-53 waits for S-22)* |

**Milestone M1: first sneak-peek demo.** Demo script steps 1–7 work on Polytex:
truck IN → weighment → sorting → deductions → rate → plant head approval → PO + GRN → stock in the Bale Yard → shift log → QC → dashboard yield.

---

### Phase 2: R2 "Stock to Cash". About 5 days.

| Lane | Stories in order |
|---|---|
| **A: Sales** | S-70 → S-72 → S-74 → S-75 |
| **B: Gate** | S-80 → S-81 |
| **C: Dashboard + alerts** | S-43 → S-54 *(S-54 waits for S-80)* |

Lanes B and C can start during Phase 1 once their dependencies are Done (S-80 needs only S-10, S-43 needs only S-40). Start them early if an agent is free.

**Milestone M2:** sales order → dispatch from QC-passed stock → outward gate pass → GST invoice → gate OUT. The dashboard side panels are live.

---

### Phase 3: R3 "Two Plants". About 4 days.

| Lane | Stories in order |
|---|---|
| **A: Packaging** | S-60 → S-63 *(S-63 waits for S-72)* |
| **B: Gate passes with approval** | S-76 → S-82 |
| **C: Demo seed (last)** | S-B0, started after S-15, S-21 and S-74 are Done and finished **after** Lanes A and B |

**Milestone M3: demo-ready.** The full 15-minute demo script (scope doc §12) runs from **Reset demo data** with no setup.

---

### Phase 4: R4 Polish. About 20 agent-days, spread across all free agents.

Run these in this order. They have few dependencies on each other, so lots of agents can work at once.

| Wave | Stories | Why this order |
|---|---|---|
| **4a: P2 that improves the demo** | S-19, S-17, S-23, S-24, S-41, S-42, S-52, S-73, S-71, S-91, S-83 | Masters and lists that the client will click on during Q&A |
| **4b: Planned buying + registers** | S-61 → S-62 → S-31, S-A0, S-A1, S-A2 | Shows the normal (pre-facto) PO next to the scrap flow. Reports at the end |
| **4c: P3 nice-to-have** | S-25, S-55, S-A3, S-44, S-64, S-B3, S-B2 | Extras. S-B2 (guided demo) is last because it walks through everything else |

**After Phase 4:** re-run the S-B0 check so the demo seed still matches the script after the new screens.

---

## 3. Full Sequence (one row per story)

This is the order for one agent, or the pick order for several. **Par** marks a story that can start alongside the row above it.

| # | Story | Title | Size | Pri | Depends on | Phase | Par |
|---|---|---|---|---|---|---|---|
| 1 | S-00 | Walking skeleton | M | P1 | none | 0 | |
| 2 | S-01 | Domain contracts, UI kit, stock ledger | M | P1 | S-00 | 0 | |
| 3 | S-B1 | Branding + theming | S | P1 | S-00 | 0 | ✔ |
| 4 | S-90 | Approvals inbox framework | M | P1 | S-01 | 1 | |
| 5 | S-10 | Gate: truck IN (mobile) | M | P1 | S-01 | 1 | ✔ |
| 6 | S-11 | Weighbridge gross / tare | S | P1 | S-10 | 1 | |
| 7 | S-12 | Sorting into grades | M | P1 | S-11 | 1 | |
| 8 | S-13 | Deductions | S | P1 | S-12 | 1 | |
| 9 | S-14 | Rate fixation + submit | M | P1 | S-13 | 1 | |
| 10 | S-15 | Approve rate → PO + GRN | L | P1 | S-14, S-90 | 1 | |
| 11 | S-16 | Purchase bill / self-invoice | M | P1 | S-15 | 1 | |
| 12 | S-18 | Scrap receipts list | S | P1 | S-10 | 1 | ✔ |
| 13 | S-20 | Machine master + targets | S | P1 | S-01 | 1 | ✔ |
| 14 | S-21 | Shift production log | L | P1 | S-20 | 1 | |
| 15 | S-22 | Downtime entry | S | P2 | S-21 | 1 | |
| 16 | S-30 | QC on lots | M | P1 | S-21 | 1 | ✔ |
| 17 | S-40 | Stock by zone | M | P1 | S-01 | 1 | ✔ |
| 18 | S-50 | Yield KPI tiles | M | P1 | S-21 | 1 | |
| 19 | S-51 | Yield chain funnel | M | P1 | S-50 | 1 | |
| 20 | S-53 | Line-wise table | S | P1 | S-50, S-22 | 1 | ✔ |
| | | **Milestone M1: Scrap to Stock** | | | | | |
| 21 | S-70 | Customers + price list | M | P1 | S-01 | 2 | |
| 22 | S-72 | Sales order + discount approval | M | P1 | S-70, S-90 | 2 | |
| 23 | S-74 | Dispatch + outward gate pass | L | P1 | S-72, S-40, S-30 | 2 | |
| 24 | S-75 | GST invoice | M | P1 | S-74 | 2 | |
| 25 | S-80 | Gate dashboard | M | P1 | S-10 | 2 | ✔ |
| 26 | S-81 | Mark OUT with doc check | S | P1 | S-80 | 2 | |
| 27 | S-43 | Low-stock alerts | S | P2 | S-40 | 2 | ✔ |
| 28 | S-54 | Dashboard side panels | M | P1 | S-90, S-43, S-80 | 2 | |
| | | **Milestone M2: Stock to Cash** | | | | | |
| 29 | S-60 | Laminators plant config + seed | M | P1 | S-01, S-20 | 3 | |
| 30 | S-63 | MTO production order | L | P1 | S-72, S-60 | 3 | |
| 31 | S-76 | Scrap sales | M | P2 | S-40, S-90, S-70 | 3 | ✔ |
| 32 | S-82 | Returnable gate pass | M | P2 | S-80, S-90 | 3 | ✔ |
| 33 | S-B0 | Demo-ready seed | M | P1 | S-15, S-21, S-74 (+ finish after 29–32) | 3 | |
| | | **Milestone M3: Demo-ready** | | | | | |
| 34 | S-19 | Dealer master + rate history | M | P2 | S-01 | 4a | ✔ |
| 35 | S-17 | Dealer payments | S | P2 | S-16 | 4a | ✔ |
| 36 | S-23 | Shift log list | S | P2 | S-21 | 4a | ✔ |
| 37 | S-24 | Lots list | S | P2 | S-21 | 4a | ✔ |
| 38 | S-41 | Stock ledger | S | P2 | S-40 | 4a | ✔ |
| 39 | S-42 | Zone transfer | S | P2 | S-40 | 4a | ✔ |
| 40 | S-52 | Yield trend | S | P2 | S-50 | 4a | ✔ |
| 41 | S-73 | SO status tracker | S | P2 | S-72 | 4a | ✔ |
| 42 | S-71 | Quotes | M | P2 | S-70 | 4a | ✔ |
| 43 | S-91 | Approval history | S | P2 | S-90 | 4a | ✔ |
| 44 | S-83 | Gate pass register | S | P2 | S-80 | 4a | ✔ |
| 45 | S-61 | PR → PO (non-scrap) | M | P2 | S-60 | 4b | |
| 46 | S-62 | GRN against PO | M | P2 | S-61, S-10 | 4b | |
| 47 | S-31 | QC on RM GRN | S | P2 | S-62 | 4b | |
| 48 | S-A0 | Yield report | S | P2 | S-23 | 4b | ✔ |
| 49 | S-A1 | Purchase register | S | P2 | S-16 | 4b | ✔ |
| 50 | S-A2 | Sales register | S | P2 | S-75 | 4b | ✔ |
| 51 | S-25 | Line status board | M | P3 | S-20, S-21 | 4c | ✔ |
| 52 | S-55 | Downtime reasons chart | S | P3 | S-22 | 4c | ✔ |
| 53 | S-A3 | Downtime report | S | P3 | S-22 | 4c | ✔ |
| 54 | S-44 | Material issue | S | P3 | S-40 | 4c | ✔ |
| 55 | S-64 | MTS packaging | S | P3 | S-60, S-21 | 4c | ✔ |
| 56 | S-B3 | Global search | S | P3 | S-01 | 4c | ✔ |
| 57 | S-B2 | Guided demo mode | M | P3 | S-B0 | 4c | |

---

## 4. Timeline by Team Size

**Total effort:** about 47.5 agent-days. **Critical path** (S-00 → S-01 → S-10 … S-16, then S-B0): about 10 agent-days, which no number of agents can shorten.

| Agents | M1 (Scrap to Stock) | M3 (Demo-ready) | All 57 done |
|---|---|---|---|
| 1 | about day 18 | about day 32 | about day 48 |
| 2 | about day 10 | about day 17 | about day 26 |
| 4 | about day 9–10 | about day 13 | about day 17 |
| 6+ | about day 9 (critical path) | about day 12 | about day 14 |

Beyond about 4 agents, the gain is small: Phase 1 is held up by the procurement chain, not by the number of agents.

---

## 5. What to Show the Client at Each Milestone

| Milestone | Pitch line | Show |
|---|---|---|
| **M1** | "Your scrap buying, the way you actually do it: rate after weighment" | Demo script steps 1–7 |
| **M2** | "From the bale yard to a GST invoice, with every truck accounted for" | Plus steps 9, 11 |
| **M3** | "Both plants, recycling and packaging, on one system" | The full script, steps 1–11 |
| **R4 done** | "Registers, reports, history: ready for daily use" | Q&A walk-throughs |

---

## 6. Risks to the Order

| Risk | Impact | Mitigation |
|---|---|---|
| S-01 contracts change after Phase 1 starts | Rework across all lanes | Freeze `src/types` after S-01. Changes go through a small PR that every lane rebases on |
| S-15 (L) overruns | M1 slips day for day | Split into S-15a (approve → PO + GRN) and S-15b (modify / reject) if it isn't Done in 2 days |
| S-21 (L) overruns | Dashboard, QC, dispatch all slip | Same: split into S-21a (input/output + yield) and S-21b (waste lines + validations) |
| Client logo or answers arrive late | Branding, grades, thresholds | Build with the defaults in User Stories §16; every value is configurable |
| S-B0 started too early | The seed misses later screens | Start it after S-74. Finish it last in Phase 3. Re-check after Phase 4 |
