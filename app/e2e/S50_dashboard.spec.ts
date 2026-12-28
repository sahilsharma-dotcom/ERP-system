import { expect, test } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.describe('S-50..S-55 Plant Head dashboard', () => {
  test('PH sees KPIs, the yield chain, trend, line table and side panels; the toggle drives KPIs and chain', async ({ page }) => {
    await resetDemo(page);
    await loginAs(page, 'PLX', 'PH');
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect(page.getByTestId('widget-kpis').getByTestId('kpi-tile')).toHaveCount(5);
    await expect(page.getByTestId('widget-chain').getByTestId('chain-stage').first()).toBeVisible();
    await expect(page.getByTestId('widget-trend').locator('.recharts-line')).toHaveCount(2);
    await expect(page.getByTestId('widget-lines')).toBeVisible();
    for (const p of ['approvals', 'trucks', 'lowstock', 'qc', 'dispatch']) await expect(page.getByTestId(`panel-${p}`)).toBeVisible();
    await page.getByTestId('widget-kpis').getByRole('radio', { name: 'Month to date' }).click();
    await expect(page.getByTestId('widget-chain').getByRole('radio', { name: 'Month to date' })).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('widget-chain').locator('[data-stage="HOT_WASH"]').click();
    await expect(page).toHaveURL(/\/production\/shift-logs\?stage=HOT_WASH/);
  });
});
