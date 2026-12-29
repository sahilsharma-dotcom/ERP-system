import { expect, type Page } from '@playwright/test';

export type PlantCode = 'PLX' | 'PLM';
export type RoleCode = 'PH' | 'GS' | 'WB' | 'PO' | 'SS' | 'QC' | 'SK' | 'SD' | 'AC';

const PLANT_CARD: Record<PlantCode, RegExp> = {
  PLX: /Pashupati Polytex — Recycling/,
  PLM: /Pashupati Laminators — Packaging/,
};
const ROLE_NAME: Record<RoleCode, string> = {
  PH: 'Plant Head', GS: 'Gate Security', WB: 'Weighbridge Operator', PO: 'Purchase Officer',
  SS: 'Shift Supervisor', QC: 'QC Inspector', SK: 'Store Keeper', SD: 'Sales / Dispatch', AC: 'Accountant',
};

/** Clear localStorage and reload, so the app re-seeds the demo fixture and shows the login screen. */
export async function resetDemo(page: Page): Promise<void> {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('page-login')).toBeVisible();
}

/** Log in through the UI as plant/role. */
export async function loginAs(page: Page, plant: PlantCode, role: RoleCode = 'PH'): Promise<void> {
  await page.goto('/login');
  const login = page.getByTestId('page-login');
  if (await login.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: PLANT_CARD[plant] }).click();
  }
  await expect(page.getByTestId('topbar')).toBeVisible();
  const current = await page.getByTestId('role-switcher').getAttribute('aria-label');
  if (current !== `Role: ${ROLE_NAME[role]}`) {
    await page.getByTestId('role-switcher').click();
    await page.getByRole('menuitemradio', { name: new RegExp(ROLE_NAME[role].replace('/', '\\/')) }).click();
  }
}
