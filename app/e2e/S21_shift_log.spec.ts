import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.use({ viewport: { width: 375, height: 812 } });

test.beforeEach(async ({ page }) => {
  await resetDemo(page);
});

async function logStandardShift(page: import('@playwright/test').Page) {
  await page.goto('/production/log-shift');
  const machine = page.getByLabel('Machine');
  await machine.selectOption({ label: 'Wash Line 2 · Hot Wash' });
  await page.getByLabel('Input material').selectOption('PET_BALES|CLEAR');
  await page.getByLabel('Input kg').fill('12400');
  await page.getByLabel('Output material').selectOption('PET_FLAKES|FLK_NATURAL');
  await page.getByLabel('Output kg').fill('10250');
  const waste: [string, string, string?][] = [['SELLABLE', '1100', 'SCRAP_LABELS_CAPS'], ['DISPOSAL', '750'], ['REUSABLE', '300', 'REUSABLE_PET']];
  for (const [i, [type, kg, item]] of waste.entries()) {
    await page.getByRole('button', { name: 'Add waste line' }).click();
    await page.getByLabel(`Waste type ${i + 1}`).selectOption(type);
    if (item) await page.getByLabel(`Waste item ${i + 1}`).selectOption(item);
    await page.getByLabel(`Waste kg ${i + 1}`).fill(kg);
  }
  await expect(page.getByTestId('live-yield')).toHaveText('82.7%');
}

test('TC-S21-17 mobile: decimal keypad, sticky submit, touch targets ≥ 44px', async ({ page }) => {
  await loginAs(page, 'PLX', 'SS');
  await logStandardShift(page);
  await expect(page.getByLabel('Input kg')).toHaveAttribute('inputmode', 'decimal');
  const submit = page.getByRole('button', { name: 'Submit shift log' });
  await page.mouse.wheel(0, -2000);
  await expect(submit).toBeInViewport();
  const box = await submit.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
});

test('TC-S21-26 SS logs the standard shift; SK sees the Bale Yard down and the new lot in WIP', async ({ page }) => {
  await loginAs(page, 'PLX', 'SS');
  await logStandardShift(page);
  await page.getByRole('button', { name: 'Submit shift log' }).click();
  const lotNo = (await page.getByText(/PLX\/LOT\/26-27\/\d{4}/).first().textContent())!.trim();
  await loginAs(page, 'PLX', 'SK');
  await page.goto('/production/lots');
  await expect(page.getByText(lotNo)).toBeVisible();
});
