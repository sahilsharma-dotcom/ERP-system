import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test('TC-S31 QC passes the seeded calcium filler GRN from the Raw material tab', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLM', 'QC');
  await page.goto('/quality/rm-checks');
  const card = page.getByTestId('rm-qc-card').first();
  await expect(card).toContainText('Calcium filler');
  await card.getByRole('button', { name: /Pass/ }).click();
  await expect(page.getByTestId('rm-qc-card')).toHaveCount(0);
});
