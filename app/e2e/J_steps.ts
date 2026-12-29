/**
 * Milestone journey steps (.scratch/erp-prototype/test-cases/E10_E11 "Milestone Journeys"), shared by JM1/JM2/JM3/JALL specs.
 * Every journey starts from Reset demo data with the clock fixed at 23-Dec-2026 10:00 IST (shift A).
 */
import { expect, type Page } from '@playwright/test';
import { loginAs, resetDemo, type PlantCode, type RoleCode } from './helpers';

export const DEMO_CLOCK = new Date('2026-12-23T10:00:00+05:30');
const DESKTOP = { width: 1280, height: 800 };
const PLANT_NAME: Record<PlantCode, string> = { PLX: 'Pashupati Polytex', PLM: 'Pashupati Laminators' };
const ROLE_NAME: Record<RoleCode, string> = {
  PH: 'Plant Head', GS: 'Gate Security', WB: 'Weighbridge Operator', PO: 'Purchase Officer',
  SS: 'Shift Supervisor', QC: 'QC Inspector', SK: 'Store Keeper', SD: 'Sales / Dispatch', AC: 'Accountant',
};

/** Fresh demo at the standard clock, logged in as PH at Polytex. */
export async function startJourney(page: Page): Promise<void> {
  await page.clock.setFixedTime(DEMO_CLOCK);
  await page.setViewportSize(DESKTOP);
  await resetDemo(page);
  await loginAs(page, 'PLX', 'PH');
}

/** Switch plant + role through the top bar (on a desktop-sized window), then resize for the actor's device. */
export async function actAs(page: Page, plant: PlantCode, role: RoleCode, viewport = DESKTOP): Promise<void> {
  await page.setViewportSize(DESKTOP);
  if (!page.url().includes('/dashboard') && !(await page.getByTestId('topbar').isVisible().catch(() => false))) await page.goto('/dashboard');
  const ps = page.getByTestId('plant-switcher');
  if ((await ps.getAttribute('aria-label')) !== `Plant: ${PLANT_NAME[plant]}`) {
    await ps.click();
    await page.getByRole('menuitemradio', { name: new RegExp(PLANT_NAME[plant]) }).click();
    await expect(ps).toHaveAttribute('aria-label', `Plant: ${PLANT_NAME[plant]}`);
  }
  const rs = page.getByTestId('role-switcher');
  if ((await rs.getAttribute('aria-label')) !== `Role: ${ROLE_NAME[role]}`) {
    await rs.click();
    await page.getByRole('menuitemradio', { name: new RegExp(ROLE_NAME[role].replace('/', '\\/')) }).click();
    await expect(rs).toHaveAttribute('aria-label', `Role: ${ROLE_NAME[role]}`);
  }
  if (viewport !== DESKTOP) await page.setViewportSize(viewport);
}

export const store = <T,>(page: Page, fn: string): Promise<T> =>
  page.evaluate((src) => {
    const db = (window as unknown as { __erp: { store: { getState: () => { db: unknown } } } }).__erp.store.getState().db;
    return new Function('db', `return (${src})(db)`)(db);
  }, fn) as Promise<T>;

/** Sum of a ledger bucket straight from the persisted store (what the inventory screens read). */
export const stockOf = (page: Page, zoneId: string, itemId?: string) =>
  store<number>(page, `(db) => Object.values(db.stockMovements).filter((m) => m.zoneId === ${JSON.stringify(zoneId)} && (${JSON.stringify(itemId ?? '')} === '' || m.itemId === ${JSON.stringify(itemId ?? '')})).reduce((s, m) => s + m.qty, 0)`);

export const bellCount = async (page: Page) => Number(await page.getByTestId('approvals-bell').getAttribute('data-count'));

// ───────────────────────────── J-M1 · Scrap to Stock ─────────────────────────────

export const VEHICLE = 'UK06AB1234';

export interface M1State { bell: number; baleYard: number; lotNo?: string }

/** Step 1: the dashboard opens on live numbers with the yield under target. */
export async function m1Dashboard(page: Page): Promise<M1State> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/dashboard');
  const kpis = page.getByTestId('widget-kpis');
  await expect(kpis.getByTestId('kpi-tile')).toHaveCount(5);
  await expect(page.getByTestId('kpi-fallback')).toHaveCount(0); // today's shifts are logged: no "month to date" fallback
  const yieldTile = kpis.getByTestId('kpi-tile').filter({ hasText: 'Overall yield' });
  await expect(yieldTile).toHaveAttribute('data-state', /amber|red/);
  // Wash Line 2 is the weak line: under target all week (trend) and still to report this shift (line table).
  await expect(page.getByTestId('widget-trend').getByTestId('trend-legend').filter({ hasText: 'Wash Line 2' })).toBeVisible();
  await expect(page.getByTestId('widget-lines')).toContainText('Wash Line 2');
  await expect(page.getByTestId('approvals-bell')).toHaveAttribute('data-count', /\d+/);
  return { bell: await bellCount(page), baleYard: await stockOf(page, 'PLX-BALE_YARD') };
}

/** Step 2: Gate Security on a phone marks the Gupta Traders truck IN. */
export async function m1TruckIn(page: Page): Promise<void> {
  await actAs(page, 'PLX', 'GS', { width: 375, height: 812 });
  await page.goto('/gate/truck-in');
  await page.getByLabel('Vehicle no.').fill(VEHICLE);
  await page.getByRole('combobox', { name: 'Dealer' }).fill('Gup');
  await page.getByRole('option', { name: /Gupta Traders/ }).click();
  await page.getByLabel(/Driver name/i).fill('Ramesh Kumar').catch(() => undefined);
  await page.getByRole('button', { name: 'Save & mark IN' }).click();
  await expect(page).toHaveURL(/\/gate\/inward$/);
  await expect(page.getByText(VEHICLE).first()).toBeVisible();
}

/** Step 3: weighbridge gross → unloaded → tare = net 12,250 kg. */
export async function m1Weigh(page: Page): Promise<void> {
  await actAs(page, 'PLX', 'WB');
  await page.goto('/gate/weighbridge');
  const gross = page.getByRole('region', { name: 'Awaiting Gross' }).getByTestId('queue-row').filter({ hasText: VEHICLE });
  await gross.getByLabel(`Gross weight ${VEHICLE}`).fill('18450');
  await gross.getByRole('button', { name: /record gross/i }).click();
  await page.getByRole('button', { name: `Mark Unloaded ${VEHICLE}` }).click();
  const tare = page.getByRole('region', { name: 'Awaiting Tare' }).getByTestId('queue-row').filter({ hasText: VEHICLE });
  await tare.getByLabel(`Tare weight ${VEHICLE}`).fill('6200');
  await tare.getByRole('button', { name: /record tare/i }).click();
  await expect(page.getByRole('region', { name: 'Weighed today' })).toContainText('12,250 kg');
}

/** Step 4: sorting, moisture 3 % on all, rates → Rate Pending, the Plant Head's bell + 1. */
export async function m1Sort(page: Page, before: M1State): Promise<string> {
  await actAs(page, 'PLX', 'PO');
  await page.goto('/procurement/receipts');
  await page.getByRole('searchbox').fill(VEHICLE);
  await page.getByRole('row', { name: new RegExp(VEHICLE) }).first().click();
  for (const [g, v] of [['Clear PET', '8100'], ['Green PET', '2400'], ['Mixed', '1500'], ['Rejects', '250']]) await page.getByLabel(`${g} kg`).fill(v);
  await page.getByRole('button', { name: /save sorting/i }).click();
  for (const g of ['Clear PET', 'Green PET', 'Mixed']) await page.getByLabel(`${g} moisture %`).fill('3');
  await page.getByRole('button', { name: /save deductions/i }).click();
  await page.getByLabel('Clear PET rate').fill('33');
  await page.getByLabel('Green PET rate').fill('24');
  await page.getByLabel('Mixed rate').fill('15');
  const remarks = page.getByLabel(/remark/i);
  for (let i = 0; i < (await remarks.count()); i++) if (await remarks.nth(i).isVisible()) await remarks.nth(i).fill('Lower grade lot, agreed with dealer');
  await page.getByRole('button', { name: /submit for approval/i }).click();
  await expect(page.getByText(/Rate pending/i).first()).toBeVisible();
  const url = page.url();
  await actAs(page, 'PLX', 'PH');
  await expect(page.getByTestId('approvals-bell')).toHaveAttribute('data-count', String(before.bell + 1));
  return url;
}

/** Step 5: PH approves → PO (post-facto) + GRN; the Bale Yard grows by the accepted kg. */
export async function m1Approve(page: Page, receiptUrl: string, before: M1State): Promise<void> {
  await actAs(page, 'PLX', 'PH');
  await page.goto(receiptUrl);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('link', { name: /GRN PLX\/GRN\// })).toBeVisible();
  await expect(page.getByRole('link', { name: /PLX\/PO\// })).toBeVisible();
  // Accepted = 8,100 + 2,400 + 1,500 less 3 % moisture = 11,640 kg (rejects fully deducted).
  await expect.poll(() => stockOf(page, 'PLX-BALE_YARD')).toBe(before.baleYard + 11640);
}

/** Step 6: Shift Supervisor on a tablet logs shift A on Wash Line 2 → 82.7 % amber, a QC-pending lot. */
export async function m1ShiftLog(page: Page): Promise<string> {
  await actAs(page, 'PLX', 'SS', { width: 768, height: 1024 });
  await page.goto('/production/log-shift');
  await page.getByRole('radio', { name: /^Shift A/ }).click();
  await page.getByLabel('Machine').selectOption({ label: 'Wash Line 2 · Hot Wash' });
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
  await page.getByRole('button', { name: 'Submit shift log' }).click();
  const lotNo = (await page.getByText(/PLX\/LOT\/26-27\/\d{4}/).first().textContent())!.match(/PLX\/LOT\/26-27\/\d{4}/)![0];
  const status = await store<string>(page, `(db) => Object.values(db.lots).find((l) => l.lotNo === ${JSON.stringify(lotNo)})?.qcStatus`);
  expect(status).toBe('PENDING');
  return lotNo;
}

/** Step 7: QC passes the lot; it leaves the queue. */
export async function m1Qc(page: Page, lotNo: string): Promise<void> {
  await actAs(page, 'PLX', 'QC', { width: 768, height: 1024 });
  await page.goto('/quality/queue');
  const card = page.getByTestId('qc-lot').filter({ hasText: lotNo });
  await card.getByRole('button', { name: /^Pass/ }).click();
  await expect(page.getByTestId('qc-lot').filter({ hasText: lotNo })).toHaveCount(0);
}

/** Step 8: back on the dashboard (reloaded) the new Wash Line 2 log is in the numbers. */
export async function m1DashboardAfter(page: Page): Promise<void> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/dashboard');
  await page.reload();
  await expect(page.getByTestId('widget-kpis').getByTestId('kpi-tile')).toHaveCount(5);
  const row = page.getByTestId('widget-lines').getByRole('row').filter({ hasText: 'Wash Line 2' });
  await expect(row).toContainText('82.7');
  await expect(page.getByTestId('widget-kpis')).toContainText('Today');
}

// ───────────────────────────── J-M2 · Stock to Cash ─────────────────────────────

export async function m2SalesOrder(page: Page, opts: { discountPct?: number } = {}): Promise<string> {
  await actAs(page, 'PLX', 'SD');
  await page.goto('/sales/orders/new');
  await page.getByLabel('Customer', { exact: false }).selectOption('C-02');
  await page.getByLabel('Item 1').selectOption('RPSF');
  await page.getByLabel('Grade 1').selectOption('SOLID_BLACK');
  await expect(page.getByLabel('Rate 1')).toHaveValue('98');
  await page.getByLabel('Qty 1').fill('5000');
  if (opts.discountPct) await page.getByLabel('Disc % 1').fill(String(opts.discountPct));
  await page.getByRole('button', { name: /Save|Confirm|Create/ }).first().click();
  await expect(page.getByTestId('page-order')).toBeVisible();
  const soNo = (await page.getByText(/PLX\/SO\/26-27\/\d{4}/).first().textContent())!.match(/PLX\/SO\/26-27\/\d{4}/)![0];
  return soNo;
}

export const soStatus = (page: Page, soNo: string) => store<string>(page, `(db) => Object.values(db.salesOrders).find((s) => s.soNo === ${JSON.stringify(soNo)})?.status`);

export async function m2Dispatch(page: Page, soNo: string): Promise<string> {
  const fgBefore = await stockOf(page, 'PLX-FG_GODOWN', 'RPSF');
  await actAs(page, 'PLX', 'SD');
  await page.goto('/sales/dispatches');
  const row = page.getByTestId('plan-row').filter({ hasText: soNo });
  await row.getByRole('link', { name: /Create dispatch/ }).click();
  await expect(page.getByTestId('page-dispatch-new')).toBeVisible();
  await page.getByLabel(/Vehicle no/).fill('UP25AB4321');
  await page.getByLabel(/Driver name/).fill('Mohd. Salim');
  await page.getByLabel('Tare (kg)').fill('7200');
  await page.getByLabel('Gross (kg)').fill('12215'); // net 5,015 kg: within 1 % of the 5,000 kg picked
  await page.getByRole('button', { name: /Save dispatch/ }).click();
  await expect(page.getByTestId('gate-pass-card')).toContainText('/GPO/');
  await expect.poll(() => stockOf(page, 'PLX-FG_GODOWN', 'RPSF')).toBe(fgBefore - 5000);
  return page.url();
}

export async function m2Invoice(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Create invoice/ }).click();
  await expect(page.getByTestId('page-invoice')).toBeVisible();
  await expect(page.getByTestId('einvoice')).toContainText('Demo — not filed');
  await expect(page.getByTestId('page-invoice')).toContainText('IGST');
  await expect(page.getByTestId('page-invoice')).toContainText(/Rupees .*Only/i);
}

export async function m2GateOut(page: Page, soNo: string): Promise<void> {
  await actAs(page, 'PLX', 'GS', { width: 375, height: 812 });
  await page.goto('/gate');
  await page.getByRole('link', { name: 'Mark OUT UP25AB4321' }).click();
  await page.getByRole('textbox', { name: 'Seal no.' }).fill('SL77881');
  await page.getByRole('button', { name: 'Mark OUT' }).click();
  await expect(page).toHaveURL(/\/gate$/);
  await page.getByRole('tab', { name: /Exited today/ }).click();
  await expect(page.getByRole('list', { name: 'Exited today' })).toContainText('UP25AB4321');
  await expect.poll(() => soStatus(page, soNo)).toBe('INVOICED');
}

export async function m2DiscountApproval(page: Page): Promise<void> {
  const soNo = await m2SalesOrder(page, { discountPct: 5 });
  await expect(page.getByText('Awaiting Plant Head approval')).toBeVisible();
  expect(await soStatus(page, soNo)).toBe('PENDING_APPROVAL');
  await actAs(page, 'PLX', 'PH');
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Sales Discount/ }).click();
  await page.getByTestId('approval-row').filter({ hasText: soNo }).click();
  await page.getByTestId('approval-detail').getByRole('button', { name: /^Approve/ }).click();
  await expect.poll(() => soStatus(page, soNo)).toBe('CONFIRMED');
}

// ───────────────────────────── J-M3 · Two Plants ─────────────────────────────

export async function m3SwitchToPlm(page: Page): Promise<void> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/dashboard');
  await actAs(page, 'PLM', 'PH');
  await expect(page.getByTestId('widget-chain').getByTestId('chain-stage').filter({ hasText: 'Baling' })).toBeVisible();
  await expect(page.getByTestId('widget-chain')).toContainText('Circular Looms');
}

export async function m3OpenPro(page: Page): Promise<string> {
  await page.goto('/packaging/orders');
  await page.getByRole('row', { name: /Cement bag 50 kg, printed/ }).first().click();
  await expect(page.getByTestId('page-production-order')).toBeVisible();
  await expect(page.getByTestId('pro-progress')).toBeVisible();
  await expect(page.getByTestId('material-check')).toBeVisible();
  return page.url();
}

async function logPro(page: Page, o: { machine: string; shift: 'A' | 'B'; input: string; inKg: string; outKg: string; count?: string }) {
  await page.goto('/production/log-shift');
  await page.getByRole('radio', { name: new RegExp(`^Shift ${o.shift}`) }).click();
  await page.getByLabel('Machine').selectOption({ label: o.machine });
  await page.getByLabel('Against production order').selectOption({ index: 1 });
  await page.getByLabel('Input material').selectOption(o.input);
  await page.getByLabel('Input kg').fill(o.inKg);
  await page.getByLabel('Output kg').fill(o.outKg);
  if (o.count) await page.getByLabel(/Output count/).fill(o.count);
  const loss = Math.round((Number(o.inKg) - Number(o.outKg)) * 100) / 100;
  if (loss > 0) {
    await page.getByRole('button', { name: 'Add waste line' }).click();
    await page.getByLabel('Waste type 1').selectOption('SELLABLE');
    await page.getByLabel('Waste item 1').selectOption({ index: 0 });
    await page.getByLabel('Waste kg 1').fill(String(loss));
  }
  await page.getByRole('button', { name: 'Submit shift log' }).click();
  await expect(page.getByText(/PLM\/LOT\/26-27\/\d{4}/).first()).toBeVisible();
}

/** Step 3: Printing, Stitching (and the Baling press) against the PRO until it completes → SO READY. */
export async function m3LogPro(page: Page, proUrl: string): Promise<void> {
  await actAs(page, 'PLM', 'SS');
  await logPro(page, { machine: 'Printing Machine 2 · Printing', shift: 'A', input: 'LAM_FABRIC|', inKg: '232', outKg: '228' });
  await logPro(page, { machine: 'Cutting & Stitching 2 · Cutting & Stitching', shift: 'A', input: 'PRINTED_FABRIC|', inKg: '388', outKg: '381' });
  await logPro(page, { machine: 'Baling Press 1 · Baling', shift: 'B', input: 'BAGS_LOOSE|', inKg: '623', outKg: '622', count: '10000' });
  await actAs(page, 'PLM', 'PH');
  await page.goto(proUrl);
  await expect(page.getByTestId('page-production-order')).toContainText(/Completed/i);
  const so = await store<string>(page, `(db) => { const p = Object.values(db.productionOrders).find((x) => x.itemId === 'CEMENT_BAG_50_PRINTED'); return db.salesOrders[p.soId].status + '|' + p.status; }`);
  expect(so).toBe('READY|COMPLETED');
}

/** Step 4: Store Keeper sells labels/caps → gate pass awaits approval, gate OUT disabled. */
export async function m3ScrapSale(page: Page): Promise<{ yardBefore: number; vehicle: string }> {
  await actAs(page, 'PLX', 'SK');
  const yardBefore = await stockOf(page, 'PLX-SCRAP_YARD', 'SCRAP_LABELS_CAPS');
  const vehicle = 'UK06CB7788';
  await page.goto('/sales/scrap-sales?sell=1');
  const form = page.getByTestId('sell-scrap-form');
  await form.getByLabel(/Scrap buyer/).selectOption({ index: 1 });
  await form.getByLabel('Item 1', { exact: true }).selectOption('SCRAP_LABELS_CAPS');
  await form.getByLabel('Kg 1', { exact: true }).fill('1100');
  await form.getByLabel('₹/kg 1', { exact: true }).fill('18');
  await form.getByLabel('Vehicle no.').fill(vehicle);
  await page.getByRole('button', { name: /Raise invoice/ }).click();
  await expect(page.getByTestId('page-scrap-sale')).toContainText('Awaiting approval');
  await actAs(page, 'PLX', 'GS', { width: 375, height: 812 });
  await page.goto('/gate');
  await page.getByRole('link', { name: `Mark OUT ${vehicle}` }).click();
  await expect(page.getByRole('button', { name: /Awaiting approval/ })).toBeDisabled();
  return { yardBefore, vehicle };
}

/** Step 5: PH approves the scrap gate pass, the gate marks it OUT, the Scrap Yard goes down. */
export async function m3ApproveAndOut(page: Page, s: { yardBefore: number; vehicle: string }): Promise<void> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Gate Pass/ }).click();
  await page.getByTestId('approval-row').filter({ hasText: /Scrap sale/ }).filter({ hasText: /SINV\/26-27\/0003/ }).click();
  await page.getByTestId('approval-detail').getByRole('button', { name: /^Approve/ }).click();
  await actAs(page, 'PLX', 'GS', { width: 375, height: 812 });
  await page.goto('/gate');
  await page.getByRole('link', { name: `Mark OUT ${s.vehicle}` }).click();
  await page.getByRole('button', { name: 'Mark OUT' }).click();
  await expect(page).toHaveURL(/\/gate$/);
  await expect.poll(() => stockOf(page, 'PLX-SCRAP_YARD', 'SCRAP_LABELS_CAPS')).toBe(s.yardBefore - 1100);
}
