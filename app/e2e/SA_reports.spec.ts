import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// S-A0..S-A3: the four reports load on the demo seed for the Plant Head, and the CSV export downloads.
test('S-A reports render with data and export CSV', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'PH');
  await page.goto('/reports/yield');
  await expect(page.getByRole('heading', { name: 'Yield report' })).toBeVisible();
  await expect(page.getByTestId('yield-row-label').first()).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /export csv/i }).click();
  expect((await dl).suggestedFilename()).toMatch(/^yield-report-machine-.*\.csv$/);

  await page.goto('/reports/purchases');
  await expect(page.getByRole('heading', { name: 'Purchase register' })).toBeVisible();
  await page.getByRole('radio', { name: 'Grade-level' }).click();
  await expect(page.getByRole('columnheader', { name: /avg ₹\/kg/i })).toBeVisible();

  await page.goto('/reports/sales');
  await expect(page.getByRole('heading', { name: 'Sales register' })).toBeVisible();

  await page.goto('/reports/downtime');
  await expect(page.getByRole('heading', { name: 'Downtime report' })).toBeVisible();
  await expect(page.getByTestId('downtime-pivot')).toBeVisible();
});
