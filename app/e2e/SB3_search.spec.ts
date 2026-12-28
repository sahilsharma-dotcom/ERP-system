import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

// S-B3: Ctrl+K opens the command palette, results are grouped, selecting one navigates.
test('S-B3 global search jumps to a scrap receipt by vehicle number', async ({ page }) => {
  await resetDemo(page);
  await loginAs(page, 'PLX', 'PH');
  await page.keyboard.press('Control+k');
  const input = page.getByPlaceholder(/search vehicle no/i);
  await expect(input).toBeFocused();
  await input.fill('UK06CA4521');
  await expect(page.getByRole('option', { name: /PLX\/SR\/.*UK06CA4521/ })).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/procurement\/receipts\/.+/);
  await expect(page.getByTestId('command-palette')).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await page.getByPlaceholder(/search vehicle no/i).fill('downtime');
  await page.getByRole('option', { name: /Downtime report/ }).click();
  await expect(page).toHaveURL(/\/reports\/downtime$/);
});
