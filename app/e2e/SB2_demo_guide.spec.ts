import { expect, test } from '@playwright/test';
import { startJourney } from './J_steps';

// S-B2 guided demo mode in a real browser: start from the URL flag, jump to a step, auto-tick, persistence across reload.
test('S-B2 demo guide: ?guide=1 starts it, a step switches role/plant/screen, progress survives a reload', async ({ page }, info) => {
  await startJourney(page);
  await page.goto('/dashboard?guide=1');
  const guide = page.getByTestId('demo-guide');
  await expect(guide).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(guide.getByTestId('demo-step')).toHaveCount(11);
  // Step 1 is a "show" step: being on the PH dashboard ticks it.
  await expect(guide.getByTestId('demo-step').first()).toHaveAttribute('data-done', 'true');
  await expect(page.getByTestId('demo-spotlight')).toHaveCount(0); // done steps are not spotlighted
  await page.screenshot({ path: info.outputPath('guide-dashboard.png') });

  await guide.getByRole('button', { name: /A scrap truck arrives/ }).click();
  await expect(page).toHaveURL(/\/gate\/truck-in$/);
  await expect(page.getByTestId('role-switcher')).toHaveAttribute('aria-label', 'Role: Gate Security');
  await expect(page.getByTestId('demo-spotlight')).toBeVisible();
  await page.screenshot({ path: info.outputPath('guide-step2.png') });

  // Do the step: it ticks itself.
  await page.getByLabel('Vehicle no.').fill('UK06AB1234');
  await page.getByRole('combobox', { name: 'Dealer' }).fill('Gup');
  await page.getByRole('option', { name: /Gupta Traders/ }).click();
  await page.getByRole('button', { name: 'Save & mark IN' }).click();
  await expect(page.getByTestId('demo-step').nth(1)).toHaveAttribute('data-done', 'true');

  await page.getByRole('button', { name: 'Minimise demo guide' }).click();
  await expect(page.getByTestId('demo-guide-pill')).toBeVisible();
  await page.reload();
  const pill = page.getByTestId('demo-guide-pill');
  await expect(pill).toContainText('step 2 of 11');
  await pill.click();
  await expect(page.getByTestId('demo-step')).toHaveCount(11);
  await expect(page.locator('[data-testid="demo-step"][data-done="true"]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Close demo guide' }).click();
  await expect(page.getByTestId('demo-guide-launcher')).toBeVisible();
});
