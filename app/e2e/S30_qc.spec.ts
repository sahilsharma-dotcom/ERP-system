import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.use({ viewport: { width: 768, height: 1024 } });

test('TC-S30-13 tablet: QC passes a fibre lot, FG Godown shows it after a reload', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'QC');
  await page.goto('/quality/queue');
  const fibre = page.getByTestId('qc-lot').filter({ hasText: 'rPSF fibre' }).first();
  const lotNo = (await fibre.getByTestId('lot-no').textContent())!.trim();
  await fibre.getByRole('button', { name: /^Pass/ }).click();
  await expect(page.getByTestId('qc-lot').filter({ hasText: lotNo })).toHaveCount(0);
  await page.reload();
  await page.goto('/production/lots');
  await page.getByRole('searchbox').fill(lotNo);
  await expect(page.getByRole('row').filter({ hasText: lotNo })).toContainText('FG Godown');
});
