import { test } from '@playwright/test';
import { m1Approve, m1Dashboard, m1DashboardAfter, m1Qc, m1ShiftLog, m1Sort, m1TruckIn, m1Weigh, startJourney } from './J_steps';

// J-M1 · Scrap to Stock (gate for Milestone M1): demo script steps 1–7.
test('J-M1 scrap truck → weighment → sorting → rate approval → GRN → shift log → QC → dashboard', async ({ page }) => {
  test.setTimeout(120_000);
  await startJourney(page);
  const before = await test.step('1 PH dashboard: yield amber/red, Wash Line 2 the weak line', () => m1Dashboard(page));
  await test.step('2 GS (375px) truck IN UK06AB1234, Gupta Traders', () => m1TruckIn(page));
  await test.step('3 WB gross 18,450 → unloaded → tare 6,200 = 12,250 kg', () => m1Weigh(page));
  const url = await test.step('4 PO sorting, moisture 3 %, rates → Rate Pending, bell + 1', () => m1Sort(page, before));
  await test.step('5 PH approves → PO + GRN, Bale Yard + accepted kg', () => m1Approve(page, url, before));
  const lot = await test.step('6 SS (768px) logs Wash Line 2 → 82.7 %, lot QC Pending', () => m1ShiftLog(page));
  await test.step('7 QC passes the lot', () => m1Qc(page, lot));
  await test.step('8 PH reloads the dashboard: the new log is in', () => m1DashboardAfter(page));
});
