import { test, expect } from '@playwright/test';
import { loginAs, resetDemo } from './helpers';

test.beforeEach(async ({ page }) => {
  await resetDemo(page);
});

test('TC-S00-10 plant and role persist across a reload', async ({ page }) => {
  await loginAs(page, 'PLX', 'PO');
  await page.reload();
  await expect(page.getByTestId('plant-switcher')).toContainText('Pashupati Polytex');
  await expect(page.getByTestId('role-switcher')).toHaveAttribute('aria-label', /Purchase Officer/);
});

test('TC-S00-11 Reset demo data clears a changed value and returns to login', async ({ page }) => {
  await loginAs(page, 'PLX');
  await page.evaluate(() => {
    const erp = (window as unknown as { __erp: { store: { setState: (fn: (s: { db: { kv: Record<string, unknown> } }) => unknown) => void } } }).__erp;
    erp.store.setState((s) => ({ ...s, db: { ...s.db, kv: { ...s.db.kv, 'hello:PLX': 'CHANGED' } } }));
  });
  await page.reload();
  await expect(page.getByText('CHANGED')).toBeVisible();
  await page.getByTestId('user-menu').click();
  await page.getByRole('menuitem', { name: /Reset demo data/ }).click();
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect(page.getByTestId('page-login')).toBeVisible();
  await page.getByRole('button', { name: /Pashupati Polytex — Recycling/ }).click();
  await expect(page.getByText('Namaste PLX')).toBeVisible();
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('TC-S00-13 375×812 shows the bottom nav and no sidebar', async ({ page }) => {
    await loginAs(page, 'PLX');
    await expect(page.getByTestId('bottom-nav')).toBeVisible();
    await expect(page.getByTestId('sidebar')).toHaveCount(0);
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('TC-S00-14 1280×800 shows the sidebar and no bottom nav', async ({ page }) => {
    await loginAs(page, 'PLX');
    await expect(page.getByTestId('sidebar')).toBeVisible();
    await expect(page.getByTestId('bottom-nav')).toHaveCount(0);
  });
});

test('TC-S01-32 /dev/kit renders with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await loginAs(page, 'PLX');
  await page.goto('/dev/kit');
  await expect(page.getByTestId('page-devkit')).toBeVisible();
  await expect(page.getByTestId('kpi-tile').first()).toBeVisible();
  expect(errors).toEqual([]);
});
