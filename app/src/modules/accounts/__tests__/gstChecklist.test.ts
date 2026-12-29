import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';
import type { ExpenseLineInput } from '../types';

const TODAY = '2026-12-23';
const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', nos: 1, billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

async function expenseSetup() {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true,
    gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  let n = 0;
  const save = (over: Record<string, unknown> = {}) => api.accounts.saveExpense({ date: TODAY, billNo: `HV/${++n}`, billDate: '2026-12-18', partyId: party.id,
    debitAccountId: hotel.id, inputType: 'GST_INPUT', lines: [line()], ...over });
  const post = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await save(over)).id);
  return { save, post };
}

const check = async (month: string, id: string) => (await api.accounts.gstChecklist(month)).checks.find((c) => c.id === id)!;

describe('MP-22 Month-end GST checklist', () => {
  beforeEach(() => dealersOnly());

  it('TC-MP22-01 RCM payable and GST input booked match the RCM and GST input registers for the same month', async () => {
    await toApproved({ dealerId: 'D-02' }).then(({ id }) => api.procurement.createBill(id, { supplierInvoiceNo: 'SP/1', supplierInvoiceDate: '2026-12-22' }));
    await toApproved({ dealerId: 'D-01', vehicle: 'UK04CD5678' }).then(({ id }) => api.procurement.createBill(id));
    asRole('AC');
    const { post } = await expenseSetup();
    await post({ lines: [line(), line({ item: 'Liquor', billQty: 1, rate: 300, gstRate: 18, input: false }), line({ item: 'Transport', gstRate: 5, rcm: true })] });
    await post({ date: '2026-11-30' });

    for (const month of ['2026-12', '2026-11', '2026-10']) {
      const c = await api.accounts.gstChecklist(month);
      const gst = await api.accounts.gstInputRegister(month);
      const rcm = await api.accounts.rcmRegister(month);
      expect(c.month).toBe(month);
      expect(c.rcmPayable).toBe(rcm.totals.tax);
      expect(c.gstInput).toEqual({ eligible: gst.totals.eligibleTax, total: gst.totals.tax });
      expect(c.rcmHref).toBe(`/accounts/rcm?month=${month}`);
      expect(c.gstInputHref).toBe(`/accounts/gst-input?month=${month}`);
    }
    expect((await api.accounts.gstChecklist('2026-12')).rcmPayable).toBeGreaterThan(0);
    expect((await api.accounts.gstChecklist('2026-10')).rcmPayable).toBe(0);
  });

  it('TC-MP22-02 vouchers still Open or Pending approval in the month are counted, each with a link', async () => {
    asRole('AC');
    const { save, post } = await expenseSetup();
    const open = await save();
    await save({ date: '2026-11-15' }); // another month
    const pending = await post({ lines: [line({ billQty: 10, rate: 3000 })] }); // above the ₹25,000 threshold
    expect(pending.status).toBe('PENDING_APPROVAL');
    await post(); // posted: clear
    const cancelled = await post();
    await api.accounts.cancelVoucher(cancelled.id, 'Wrong bill');
    await api.accounts.createJournal({ date: TODAY, lines: [{ accountId: std('BANK'), debit: 10 }, { accountId: std('CASH'), credit: 10 }] });

    const o = await check('2026-12', 'OPEN_VOUCHERS');
    expect(o).toMatchObject({ clear: false, count: 1 });
    expect(o.items).toEqual([expect.objectContaining({ id: open.id, date: TODAY, href: `/accounts/vouchers/${open.id}` })]);
    const p = await check('2026-12', 'PENDING_VOUCHERS');
    expect(p).toMatchObject({ clear: false, count: 1 });
    expect(p.items.map((i) => i.id)).toEqual([pending.id]);
    expect(await check('2026-11', 'OPEN_VOUCHERS')).toMatchObject({ clear: false, count: 1 });
    expect(await check('2026-11', 'PENDING_VOUCHERS')).toMatchObject({ clear: true, count: 0, items: [] });
  });

  it('TC-MP22-03 Scrap receipts from unregistered dealers whose Self-invoice is missing are counted until the Self-invoice is made', async () => {
    const unreg = await toApproved({ dealerId: 'D-01', vehicle: 'UK04CD5678' });
    await toApproved({ dealerId: 'D-02' }); // registered: needs a Purchase bill, not a Self-invoice
    asRole('AC');

    const c = await check('2026-12', 'SELF_INVOICE_MISSING');
    expect(c).toMatchObject({ clear: false, count: 1 });
    expect(c.items).toEqual([expect.objectContaining({ id: unreg.id, href: `/procurement/receipts/${unreg.id}`, date: TODAY })]);
    expect(c.items[0].label).toMatch(/Gupta Traders/);
    expect(await check('2026-11', 'SELF_INVOICE_MISSING')).toMatchObject({ clear: true, count: 0 });

    asRole('PO');
    await api.procurement.createBill(unreg.id);
    asRole('AC');
    expect(await check('2026-12', 'SELF_INVOICE_MISSING')).toMatchObject({ clear: true, count: 0, items: [] });
  });

  it('TC-MP22-04 an empty month is clear on every check', async () => {
    asRole('AC');
    const c = await api.accounts.gstChecklist('2026-12');
    expect(c).toMatchObject({ rcmPayable: 0, gstInput: { eligible: 0, total: 0 } });
    expect(c.checks.map((x) => [x.id, x.clear, x.count])).toEqual([
      ['OPEN_VOUCHERS', true, 0], ['PENDING_VOUCHERS', true, 0], ['SELF_INVOICE_MISSING', true, 0],
    ]);
  });

  it('TC-MP22-05 a bad month is refused and only accounts roles may open the checklist', async () => {
    asRole('AC');
    await expect(api.accounts.gstChecklist('2026-13')).rejects.toMatchObject({ code: 'VALIDATION' });
    asRole('GS');
    await expect(api.accounts.gstChecklist('2026-12')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
