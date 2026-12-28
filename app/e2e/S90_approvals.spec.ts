import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// S-90 AC5: non-PH roles see their own requests read-only; S-91 history page loads.
test('S-90 inbox is read-only for Sales and history is reachable', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'SD');
  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'My approval requests' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await page.goto('/approvals/history');
  await expect(page.getByRole('heading', { name: 'Approval history' })).toBeVisible();
});
