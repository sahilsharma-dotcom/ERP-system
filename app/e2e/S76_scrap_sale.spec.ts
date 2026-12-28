import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// S-76: Store Keeper sells scrap → PH approves the GATE_PASS item → gate marks OUT.
test('S-76 scrap sale needs approval before the truck leaves', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'SK');
  await page.goto('/sales/scrap-sales?sell=1');
  const form = page.getByTestId('sell-scrap-form');
  await form.getByLabel(/Scrap buyer/).selectOption({ index: 1 });
  await form.getByLabel('Item 1', { exact: true }).selectOption('SCRAP_LABELS_CAPS');
  await form.getByLabel('Kg 1', { exact: true }).fill('1100');
  await form.getByLabel('₹/kg 1', { exact: true }).fill('18');
  await form.getByLabel('Vehicle no.').fill('UK06AB1234');
  await page.getByRole('button', { name: /Raise invoice/ }).click();
  await expect(page.getByTestId('page-scrap-sale')).toContainText('Awaiting approval');
  const invoiceNo = (await page.getByTestId('page-scrap-sale').getByText(/PLX\/SINV\//).first().textContent())!.match(/PLX\/SINV\/[\d-]+\/\d+/)![0];

  await page.getByTestId('role-switcher').click();
  await page.getByRole('menuitemradio', { name: /Plant Head/ }).click();
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Gate Pass/ }).click();
  // The demo seed may already hold older gate passes; ours is the newest (list is oldest first).
  await page.getByTestId('approval-row').last().click();
  const pending = page.getByRole('tab', { name: /Gate Pass/ });
  const before = Number((await pending.textContent())!.match(/(\d+)$/)![1]);
  await page.getByTestId('approval-detail').getByRole('button', { name: /^Approve/ }).click();
  await expect(pending).toHaveText(new RegExp(`${before - 1}$`));
  await page.goto('/sales/scrap-sales');
  await expect(page.getByRole('row', { name: new RegExp(invoiceNo.replace(/\//g, '\\/')) })).toContainText('Approved · at gate');
});
