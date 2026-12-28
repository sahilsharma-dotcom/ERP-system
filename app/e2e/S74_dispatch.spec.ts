import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// TC-S74-11 / S-75: plan → pick (FIFO) → weigh → save → invoice; the gate (S-80) sees the truck with a GPO badge.
test('S-74 dispatch to invoice', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'SD');
  await page.goto('/sales/dispatches');
  const row = page.getByTestId('plan-row').first();
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: /Create dispatch/ }).click();
  await expect(page.getByTestId('page-dispatch-new')).toBeVisible();
  await page.getByLabel(/Vehicle no/).fill('UK06AB1234');
  await page.getByLabel(/Driver name/).fill('Ramesh Kumar');
  await page.getByRole('button', { name: /Save dispatch/ }).click();
  await expect(page.getByTestId('gate-pass-card')).toContainText('/GPO/');
  await page.getByRole('button', { name: /Create invoice/ }).click();
  await expect(page.getByTestId('einvoice')).toContainText('Demo — not filed');
  await page.reload();
  await expect(page.getByTestId('page-invoice')).toBeVisible();
  await loginAs(page, 'PLX', 'GS');
  await page.goto('/gate');
  await expect(page.getByText('UK06AB1234').first()).toBeVisible();
});
