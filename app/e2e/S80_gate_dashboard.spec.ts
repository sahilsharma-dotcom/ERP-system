import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.use({ viewport: { width: 375, height: 812 } });
test.beforeEach(async ({ page }) => { await resetDemo(page); });

test('TC-S80-07 375px: tabs and cards are usable, no horizontal scroll', async ({ page }) => {
  await loginAs(page, 'PLX', 'GS');
  await page.goto('/gate');
  await expect(page.getByRole('tab', { name: /Inside/ })).toBeVisible();
  await page.getByRole('tab', { name: /Expected/ }).click();
  await page.getByRole('tab', { name: /Exited today/ }).click();
  await page.getByRole('tab', { name: /Inside/ }).click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('TC-S81-09 inward scrap: gate IN → gross → unload → tare → gate OUT on mobile', async ({ page }) => {
  await loginAs(page, 'PLX', 'GS');
  await page.goto('/gate/truck-in');
  await page.getByLabel('Vehicle no.').fill('UK06AB1234');
  await page.getByRole('combobox', { name: 'Dealer' }).fill('Gup');
  await page.getByRole('option', { name: /Gupta Traders, Rudrapur/ }).click();
  await page.getByRole('button', { name: 'Save & mark IN' }).click();
  await expect(page).toHaveURL(/\/gate\/inward$/);

  // Weighbridge steps as the Weighbridge Operator.
  await loginAs(page, 'PLX', 'WB');
  await page.goto('/gate/weighbridge');
  const grossRow = page.getByRole('region', { name: 'Awaiting Gross' }).getByTestId('queue-row').filter({ hasText: 'UK06AB1234' });
  await grossRow.getByLabel('Gross weight UK06AB1234').fill('18450');
  await grossRow.getByRole('button', { name: /record gross/i }).click();
  await page.getByRole('button', { name: 'Mark Unloaded UK06AB1234' }).click();
  const tareRow = page.getByRole('region', { name: 'Awaiting Tare' }).getByTestId('queue-row').filter({ hasText: 'UK06AB1234' });
  await tareRow.getByLabel('Tare weight UK06AB1234').fill('6200');
  await tareRow.getByRole('button', { name: /record tare/i }).click();
  await expect(page.getByRole('region', { name: 'Weighed today' })).toContainText('UK06AB1234');

  await loginAs(page, 'PLX', 'GS');
  await page.goto('/gate');
  await page.getByRole('link', { name: 'Mark OUT UK06AB1234' }).click();
  await page.getByRole('button', { name: 'Mark OUT' }).click();
  await expect(page).toHaveURL(/\/gate$/);
  await page.getByRole('tab', { name: /Exited today/ }).click();
  await expect(page.getByRole('list', { name: 'Exited today' })).toContainText('UK06AB1234');
});
