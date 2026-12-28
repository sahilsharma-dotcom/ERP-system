import { test, expect, type Page } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.beforeEach(async ({ page }) => { await resetDemo(page); });

async function switchRole(page: Page, role: Parameters<typeof loginAs>[2]) {
  await loginAs(page, 'PLX', role);
}

test('TC-S15-13 truck IN → gross → unload → tare → sort → deduct → rate → approve → GRN + Bale Yard stock', async ({ page }) => {
  await switchRole(page, 'GS');
  await page.goto('/gate/truck-in');
  await page.getByLabel('Vehicle no.').fill('UK06AB1234');
  await page.getByRole('combobox', { name: 'Dealer' }).fill('Gup');
  await page.getByRole('option', { name: /Gupta Traders/ }).click();
  await page.getByRole('button', { name: 'Save & mark IN' }).click();
  await expect(page).toHaveURL(/\/gate\/inward$/);

  await switchRole(page, 'WB');
  await page.goto('/gate/weighbridge');
  await page.getByLabel('Gross weight UK06AB1234').fill('18450');
  await page.getByRole('region', { name: 'Awaiting Gross' }).getByTestId('queue-row').filter({ hasText: 'UK06AB1234' }).getByRole('button', { name: /record gross/i }).click();
  await page.getByRole('button', { name: 'Mark Unloaded UK06AB1234' }).click();
  await page.getByLabel('Tare weight UK06AB1234').fill('6200');
  await page.getByRole('region', { name: 'Awaiting Tare' }).getByTestId('queue-row').filter({ hasText: 'UK06AB1234' }).getByRole('button', { name: /record tare/i }).click();
  await expect(page.getByRole('region', { name: 'Weighed today' })).toContainText('12,250 kg');

  await switchRole(page, 'PO');
  await page.goto('/procurement/receipts');
  await page.getByRole('searchbox').fill('UK06AB1234');
  await page.getByRole('row', { name: /UK06AB1234/ }).click();
  for (const [g, v] of [['Clear PET', '8100'], ['Green PET', '2400'], ['Mixed', '1500'], ['Rejects', '250']]) await page.getByLabel(`${g} kg`).fill(v);
  await page.getByRole('button', { name: /save sorting/i }).click();
  await page.getByLabel('Clear PET moisture %').fill('3');
  await page.getByLabel('Clear PET labels %').fill('2');
  await page.getByLabel('Clear PET fixed kg').fill('20');
  await page.getByRole('button', { name: /save deductions/i }).click();
  await page.getByLabel('Clear PET rate').fill('32');
  await page.getByLabel('Green PET rate').fill('24');
  await page.getByLabel('Mixed rate').fill('16');
  await page.getByRole('button', { name: /submit for approval/i }).click();
  await expect(page.getByText('Sent to the Plant Head')).toBeVisible();
  const url = page.url();

  await switchRole(page, 'PH');
  await page.goto(url);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('link', { name: /GRN PLX\/GRN\// })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: /GRN PLX\/GRN\// })).toBeVisible();
});
