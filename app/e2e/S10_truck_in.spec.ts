import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.use({ viewport: { width: 375, height: 812 } });
test.beforeEach(async ({ page }) => { await resetDemo(page); });

test('TC-S10-16 mobile: GS marks a truck IN and it survives a reload', async ({ page }) => {
  await loginAs(page, 'PLX', 'GS');
  await page.goto('/gate/inward');
  await page.getByRole('button', { name: '+ Truck IN' }).click();
  await page.getByLabel('Vehicle no.').fill('uk06ab1234');
  await expect(page.getByLabel('Vehicle no.')).toHaveValue('UK06AB1234');
  await page.getByLabel('Driver name').fill('Ramesh Kumar');
  await page.getByLabel('Driver mobile').fill('9876543210');
  await page.getByRole('combobox', { name: 'Dealer' }).fill('Gup');
  await page.getByRole('option', { name: /Gupta Traders, Rudrapur/ }).click();
  await page.getByRole('button', { name: 'Save & mark IN' }).click();
  await expect(page).toHaveURL(/\/gate\/inward$/);
  const list = page.getByRole('list', { name: 'Inside plant' });
  await expect(list.getByTestId('inside-truck').first()).toContainText('UK06AB1234');
  await page.reload();
  await expect(page.getByRole('list', { name: 'Inside plant' })).toContainText('UK06AB1234');
});
