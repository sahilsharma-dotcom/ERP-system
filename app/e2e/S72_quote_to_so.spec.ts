import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// S-71 / S-72 / S-90: quote → SO with a deep discount → PH approves in the inbox (persists across reload).
test('S-72 quote to SO with discount approval', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'SD');
  await page.goto('/sales/quotes/new');
  await page.getByLabel('Customer', { exact: false }).selectOption('C-01');
  await page.getByLabel('Item 1').selectOption('RPSF');
  await page.getByLabel('Grade 1').selectOption('SOLID_BLACK');
  await expect(page.getByLabel('Rate 1')).toHaveValue('98');
  await page.getByLabel('Qty 1').fill('5000');
  await page.getByLabel('Disc % 1').fill('5');
  await page.getByRole('button', { name: /Save draft/ }).click();
  await expect(page.getByTestId('page-quote')).toBeVisible();
  await page.getByRole('button', { name: /Mark accepted/ }).click();
  await page.getByRole('button', { name: /Convert to SO/ }).click();
  await expect(page.getByText('Awaiting Plant Head approval')).toBeVisible();

  await page.reload();
  await page.getByTestId('role-switcher').click();
  await page.getByRole('menuitemradio', { name: /Plant Head/ }).click();
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Sales Discount/ }).click();
  const detail = page.getByTestId('approval-detail');
  await expect(detail).toContainText('Himalaya Cement Works');
  await detail.getByRole('button', { name: /^Approve/ }).click();
  await page.goto('/approvals/history');
  await expect(page.getByTestId('history-row').first()).toContainText('Approved');
});
