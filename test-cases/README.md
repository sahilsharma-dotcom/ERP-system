# Pashupati ERP Prototype: Test Cases (TDD)

**Stories:** [../ERP_User_Stories.md](../ERP_User_Stories.md) · **Build order:** [../ERP_Implementation_Order.md](../ERP_Implementation_Order.md)

These are the test cases for every user story. In TDD the agent picking up story S-XX:
1. **Red:** writes the tests in this spec for S-XX first and runs them. They must fail.
2. **Green:** implements only enough code to make them pass.
3. **Refactor:** cleans up with the tests still green.

A story is **not Done** until every test case listed for it passes. If a test case turns out to be wrong, raise it with the PO and fix the spec; don't just delete the test.

---

## Files

| File | Stories |
|---|---|
| [E0_foundation.md](E0_foundation.md) | S-00, S-01 |
| [E1_procurement.md](E1_procurement.md) | S-10 – S-19 |
| [E2_E3_production_quality.md](E2_E3_production_quality.md) | S-20 – S-25, S-30, S-31 |
| [E4_E5_inventory_dashboard.md](E4_E5_inventory_dashboard.md) | S-40 – S-44, S-50 – S-55 |
| [E6_packaging.md](E6_packaging.md) | S-60 – S-64 |
| [E7_sales.md](E7_sales.md) | S-70 – S-76 |
| [E8_E9_gate_approvals.md](E8_E9_gate_approvals.md) | S-80 – S-83, S-90, S-91 |
| [E10_E11_reports_demo.md](E10_E11_reports_demo.md) | S-A0 – S-A3, S-B0 – S-B3, plus the milestone E2E journeys |

---

## Test levels

| Code | Level | Tool | What it covers | Where it lives |
|---|---|---|---|---|
| **U** | Unit | Vitest | Pure business rules: calculations, validation, status transitions, the `api/` functions against an in-memory store | `src/**/__tests__/*.test.ts` beside the code |
| **C** | Component / integration | Vitest + React Testing Library + user-event (jsdom) | A screen rendered inside the real app providers and store: form behaviour, what's visible, what a click changes | `src/modules/**/__tests__/*.test.tsx` |
| **E** | End-to-end | Playwright (Chromium) | A real browser on the dev build: cross-module journeys, persistence across reloads, mobile viewports | `e2e/*.spec.ts` |

**Rule of thumb:** every acceptance criterion gets at least one test. Calculations get **U** tests with boundary values. What the user sees gets **C** tests. Only flows across modules, persistence or the mobile layout get **E** tests (they're slow).

---

## Shared test setup (built in S-00 / S-01, used by everyone)

| Helper | Purpose |
|---|---|
| `renderWithApp(ui \| { route }, { plant, role, fixture })` | Renders inside the router, store and theme providers, logged in as the given plant and role |
| `loadFixture(name)` | Loads a named, deterministic store state (see below) |
| `resetStore()` | Clears the store and localStorage between tests (runs in `beforeEach`) |
| `freezeTime('2026-12-23T10:00:00+05:30')` | `vi.useFakeTimers()` with a fixed clock. **Default for all U/C tests**, which makes the default shift **A** |
| `api` delay | Set to **0 ms** in tests (`setApiDelay(0)`) |
| Playwright `test.use({ viewport: { width: 375, height: 812 } })` | For mobile-tagged stories |
| `e2e/helpers.ts` | `loginAs(page, plant, role)`, `resetDemo(page)` |

### Named fixtures

| Fixture | Contents |
|---|---|
| `empty` | Plants, zones, items, grades and machines only. No transactions |
| `procurement` | `empty` + 15 dealers (D-01 "Gupta Traders, Rudrapur", **unregistered**; D-02 "Sharma Plastics, Kashipur", **registered**, GSTIN `05AABCS1234F1Z5`) + 60 days of past scrap receipts |
| `production` | `empty` + stock in the Bale Yard (Clear PET bales 90,000 kg) + 30 days of shift logs for Plant A |
| `sales` | `production` + 10 customers (C-01 "Himalaya Cement Works", Uttarakhand, intra-state; C-02 "Kisan Fertilisers Ltd", Uttar Pradesh, inter-state) + price list + FG stock with QC-passed lots |
| `laminators` | Plant B items, machines, zones and 30 days of shift logs |
| `demo` | The S-B0 demo seed |

### Standard test values (use these so the tests read alike)

| Thing | Value |
|---|---|
| Today | 23-Dec-2026, 10:00 IST (shift A, FY 26-27) |
| Truck | `UK06AB1234`, driver "Ramesh Kumar", 9876543210 |
| Weighment | Gross 18,450 kg, tare 6,200 kg → **net 12,250 kg** |
| Sorting | Clear 8,100 · Green 2,400 · Mixed 1,500 · Rejects 250 (= 12,250) |
| Today's average rate, Clear PET | ₹32.00 / kg |
| Shift log | Wash Line 2 (target 85%): input 12,400 kg Clear PET bales → output 10,250 kg Natural flakes |

---

## Test case format

`TC-<story>-<nn>` · Level · AC covered · Test · Expected result.

Test names in code must start with the TC id, for example:
`it('TC-S11-03 net = gross − tare', …)`. That lets coverage of the spec be checked with `grep`.

## Definition of Done (testing)

- [ ] Every TC for the story is written first and failed before the code existed (note in the PR: "red at <commit>")
- [ ] All the story's TCs pass. `npm test` and `npm run e2e -- --grep S-XX` are green
- [ ] No other story's tests broke
- [ ] No `it.skip` or `test.only` left behind
- [ ] Unit coverage of the `lib/` and `logic.ts` files the story touched is **≥ 90% of lines**
