/**
 * Maharishi parity journey steps (ticket 23), used by JMP_parity_happy_path.spec.ts.
 * Starts from Reset demo data with the clock fixed at 23-Dec-2026 10:00 IST (see `startJourney` in J_steps.ts).
 */
import { expect, type Page } from '@playwright/test';
import { actAs, store } from './J_steps';
import type { PlantCode } from './helpers';

export const HOTEL_BILL_NO = 'RR/2701';
const HOTEL_VENDOR = 'PLX-SVC-11'; // Rudrapur Residency in the accounts demo
export const DISPATCH_VEHICLE = 'UP25AB4321'; // the J-M2 dispatch truck

const voucherOf = (page: Page, id: string) =>
  store<{ status: string; no?: string }>(page, `(db) => { const v = db.vouchers[${JSON.stringify(id)}]; return { status: v.status, no: v.no }; }`);

/** Accountant books a ₹33,600 hotel bill (10 nights × ₹3,000 + 12 % GST): above the ₹25,000 threshold, so it waits for the Plant Head. */
export async function mpBookHotelExpense(page: Page): Promise<string> {
  await actAs(page, 'PLX', 'AC');
  await page.goto('/accounts/expense/new');
  await expect(page.getByRole('heading', { name: 'Direct expense' })).toBeVisible();
  await page.getByLabel(/^Bill No/).fill(HOTEL_BILL_NO);
  const billFrom = page.getByRole('combobox', { name: 'Bill From' });
  await billFrom.click();
  await billFrom.fill('Rudrapur Res');
  await page.getByRole('listbox').getByRole('option', { name: /Rudrapur Residency/ }).click();
  await expect(page.getByTestId('billfrom-gstin')).toContainText('05AAAFR0011A1Z1');
  await page.getByLabel(/^Debit A\/c/).selectOption({ label: 'Hotel & Lodging' });
  await expect(page.getByLabel('GST % line 1')).toHaveValue('12');
  await page.getByLabel('Item/Service line 1').fill('Room charges (customer visit)');
  await page.getByLabel('Bill Qty line 1').fill('10');
  await page.getByLabel('Rate line 1').fill('3000');
  await page.getByLabel(/^Exps of Emp/).fill('Sales team');
  await page.getByRole('button', { name: 'Post voucher' }).click();
  await expect(page.getByTestId('expense-approval-status')).toContainText('Waiting for Plant Head approval');
  const id = page.url().match(/\/accounts\/vouchers\/([^/?#]+)/)![1];
  expect((await voucherOf(page, id)).status).toBe('PENDING_APPROVAL');
  return id;
}

/** Plant Head approves it from the inbox; it posts and gets its DE number. */
export async function mpApproveExpense(page: Page, voucherId: string): Promise<string> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Expenses/ }).click();
  await page.getByTestId('approval-row').filter({ hasText: `Bill ${HOTEL_BILL_NO}` }).click();
  await expect(page.getByTestId('expense-approval-detail').getByTestId('ap-expense-net')).toContainText('33,600');
  await page.getByTestId('approval-detail').getByRole('button', { name: /^Approve/ }).click();
  await expect.poll(async () => (await voucherOf(page, voucherId)).status).toBe('POSTED');
  const no = (await voucherOf(page, voucherId)).no!;
  expect(no).toMatch(/^PLX\/DE\/26-27\/\d{4}$/);
  return no;
}

/** The Accountant sees it credited on the hotel's party statement and in December's GST input register. */
export async function mpStatementAndGstInput(page: Page, deNo: string): Promise<void> {
  await actAs(page, 'PLX', 'AC');
  await page.goto(`/accounts/statement/party:${HOTEL_VENDOR}`);
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: deNo }) });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('33,600.00');
  await page.goto('/accounts/gst-input?month=2026-12');
  await expect(page.getByRole('heading', { name: 'GST input register' })).toBeVisible();
  const gst = page.getByTestId('register-row').filter({ hasText: HOTEL_BILL_NO });
  await expect(gst).toHaveCount(1);
  await expect(gst).toContainText(deNo);
  await expect(gst).toContainText('30,000.00');
  await expect(gst).toContainText('1,800.00');
}

export interface DispatchRef { id: string; dnNo: string; gatePassId: string; gatePassNo: string }

export const dispatchOfSo = (page: Page, soNo: string) =>
  store<DispatchRef>(page, `(db) => {
    const so = Object.values(db.salesOrders).find((s) => s.soNo === ${JSON.stringify(soNo)});
    const d = Object.values(db.dispatches).find((x) => x.soId === so.id);
    return { id: d.id, dnNo: d.dnNo, gatePassId: d.gatePassId, gatePassNo: db.gatePasses[d.gatePassId].passNo };
  }`);

/** Weighbridge weighs the dispatch truck: empty 7,200 kg, link to the Dispatch, loaded 12,100 kg → net 4,900 kg against 5,000 kg invoiced. */
export async function mpWeighShort(page: Page, d: DispatchRef): Promise<void> {
  await actAs(page, 'PLX', 'WB');
  await page.goto('/weighbridge');
  await page.getByRole('button', { name: /New weigh slip/ }).click();
  const start = page.getByRole('dialog');
  await start.getByLabel('Vehicle no.').fill(DISPATCH_VEHICLE);
  await start.getByLabel('Purpose').selectOption('SALES_DISPATCH');
  await start.getByLabel('First weight').fill('7200');
  await start.getByRole('button', { name: /Save first weight/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const row = page.getByRole('row').filter({ hasText: DISPATCH_VEHICLE });
  const slipNo = (await row.textContent())!.match(/PLX\/WBS\/26-27\/\d{4}/)![0];

  await page.getByRole('button', { name: `Link slip ${slipNo}` }).click();
  const linkDlg = page.getByRole('dialog');
  await linkDlg.getByLabel('Document type').selectOption('DISPATCH');
  await linkDlg.getByLabel('Document', { exact: true }).selectOption(d.id);
  await linkDlg.getByRole('button', { name: /Save links/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row).toContainText(d.dnNo);

  await page.getByRole('button', { name: `Second weight ${DISPATCH_VEHICLE}` }).click();
  const second = page.getByRole('dialog');
  await second.getByLabel('Second weight').fill('12100');
  await second.getByRole('button', { name: /Save second weight/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row).toContainText('Complete');
}

/** Sales sees the hold on the Dispatch; the gate cannot let the truck out. */
export async function mpSeeHold(page: Page, d: DispatchRef): Promise<void> {
  await actAs(page, 'PLX', 'SD');
  await page.goto(`/sales/dispatches/${d.id}`);
  const card = page.getByRole('region', { name: 'Loaded vs invoiced weight' });
  await expect(card).toContainText('4,900 kg');
  await expect(card).toContainText('-100 kg');
  await expect(card).toContainText('On weight hold');
  await actAs(page, 'PLX', 'GS', { width: 375, height: 812 });
  await page.goto('/gate');
  await page.getByRole('link', { name: `Mark OUT ${DISPATCH_VEHICLE}` }).click();
  await page.getByRole('textbox', { name: 'Seal no.' }).fill('SL77881');
  await expect(page.getByText(/weight hold/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark OUT/ })).toBeDisabled();
}

/** Plant Head releases the hold with a reason. */
export async function mpReleaseHold(page: Page, d: DispatchRef): Promise<void> {
  await actAs(page, 'PLX', 'PH');
  await page.goto('/approvals');
  await page.getByRole('tab', { name: /Weight holds/ }).click();
  await page.getByTestId('approval-row').filter({ hasText: d.gatePassNo }).click();
  const detail = page.getByTestId('weight-hold-detail');
  await expect(detail).toContainText(d.dnNo);
  await detail.getByLabel('Release reason').fill('Customer accepts the short load');
  await page.getByTestId('approval-detail').getByRole('button', { name: /^Approve/ }).click();
  await expect.poll(() => store<string>(page, `(db) => Object.values(db.approvals).find((a) => a.type === 'WEIGHT_HOLD' && a.refId === ${JSON.stringify(d.gatePassId)}).status`)).toBe('APPROVED');
}

interface TrialBalance { plant: string; debit: number; credit: number; entries: number }

/** Debit and credit totals (paise) of a plant's books, through `api.accounts.trialBalance` (as booksInvariant.test.ts checks). */
export async function booksOf(page: Page, plant: PlantCode): Promise<{ dr: number; cr: number; n: number }> {
  const tb = await page.evaluate((p) => (window as unknown as { __erp: { api: { accounts: { trialBalance: (plant: string) => Promise<TrialBalance> } } } })
    .__erp.api.accounts.trialBalance(p), plant);
  return { dr: Math.round(tb.debit * 100), cr: Math.round(tb.credit * 100), n: tb.entries };
}
