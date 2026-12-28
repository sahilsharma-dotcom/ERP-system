import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.beforeEach(async ({ page }) => {
  await resetDemo(page);
});

test('TC-S60-14 PLM shift log for Tape Line 1 saves and posts to PLM zones', async ({ page }) => {
  await loginAs(page, 'PLM', 'SS');
  await page.goto('/production/log-shift');
  await page.getByLabel('Machine').selectOption({ label: 'Tape Line 1 · Tape Extrusion' });
  await page.getByLabel('Input kg').fill('1000');
  await page.getByLabel('Output kg').fill('990');
  await page.getByRole('button', { name: 'Submit shift log' }).click();
  await expect(page.getByText(/WIP Area/).first()).toBeVisible();
});

test('S-60 Laminators overview shows the packaging stage flow', async ({ page }) => {
  await loginAs(page, 'PLM', 'PH');
  await page.goto('/packaging');
  const flow = page.getByTestId('stage-flow');
  await expect(flow).toContainText('Circular Looms');
  await expect(flow).toContainText('Lamination / Coating');
});
