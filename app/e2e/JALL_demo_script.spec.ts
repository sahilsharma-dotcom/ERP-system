import { expect, test } from '@playwright/test';
import {
  actAs, m1Approve, m1Dashboard, m1DashboardAfter, m1Qc, m1ShiftLog, m1Sort, m1TruckIn, m1Weigh, m2Dispatch, m2GateOut, m2Invoice, m2SalesOrder,
  m3ApproveAndOut, m3LogPro, m3OpenPro, m3ScrapSale, m3SwitchToPlm, startJourney, stockOf,
} from './J_steps';

// J-ALL · the full 15-minute demo script (scope doc §12) from Reset demo data. Must pass before every client demo.
test('TC-SB0-10 J-ALL full demo script on a fresh reset', async ({ page }) => {
  test.setTimeout(300_000);
  await startJourney(page);
  const before = await m1Dashboard(page);
  const linesBefore = await page.getByTestId('widget-lines').getByText(/\d+ \/ \d+ logged/).textContent();
  const fgBefore = await stockOf(page, 'PLX-FG_GODOWN');

  await test.step('J-M1 · scrap to stock', async () => {
    await m1TruckIn(page);
    await m1Weigh(page);
    const url = await m1Sort(page, before);
    await m1Approve(page, url, before);
    const lot = await m1ShiftLog(page);
    await m1Qc(page, lot);
    await m1DashboardAfter(page);
  });
  await test.step('J-M3 1–3 · Laminators order to completion', async () => {
    await m3SwitchToPlm(page);
    const pro = await m3OpenPro(page);
    await m3LogPro(page, pro);
  });
  await test.step('J-M2 1–4 · stock to cash', async () => {
    const so = await m2SalesOrder(page);
    await m2Dispatch(page, so);
    await m2Invoice(page);
    await m2GateOut(page, so);
  });
  await test.step('J-M3 4–5 · scrap sale with gate-pass approval', async () => {
    const sale = await m3ScrapSale(page);
    await m3ApproveAndOut(page, sale);
  });
  await test.step('Close on the dashboard: the numbers changed', async () => {
    await actAs(page, 'PLX', 'PH');
    await page.goto('/dashboard');
    await expect(page.getByTestId('widget-kpis').getByTestId('kpi-tile')).toHaveCount(5);
    await expect(page.getByTestId('widget-lines').getByText(/\d+ \/ \d+ logged/)).not.toHaveText(linesBefore!);
    await expect(page.getByTestId('widget-lines').getByRole('row').filter({ hasText: 'Wash Line 2' })).toContainText('82.7');
    expect(await stockOf(page, 'PLX-BALE_YARD')).toBe(before.baleYard + 11640 - 12400);
    expect(await stockOf(page, 'PLX-FG_GODOWN')).not.toBe(fgBefore);
    for (const p of ['approvals', 'trucks', 'lowstock', 'qc', 'dispatch']) await expect(page.getByTestId(`panel-${p}`)).toBeVisible();
  });
});
