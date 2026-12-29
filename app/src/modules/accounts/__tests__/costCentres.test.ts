import { api } from '@/api';
import { loadFreshStart } from '@/data/fixtures';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const names = async (f?: { includeInactive?: boolean }) => (await api.accounts.costCentres(f)).map((c) => c.name);

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', billQty: 1, rate: 1000, gstRate: 12, rcm: false, input: true, ...over });

async function setup() {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
  const cc = Object.fromEntries((await api.accounts.costCentres()).map((c) => [c.name, c.id]));
  let n = 0;
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: `HV/${++n}`, billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], ...over,
  });
  const book = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await api.accounts.saveExpense(draft(over))).id);
  return { cc, draft, book };
}

describe('MP-04 Cost centres', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP04-01 each plant starts with its own seeded cost centres', async () => {
    expect(await names()).toEqual(['Washing Line', 'Fibre Line', 'Admin']);
    asRole('AC', 'PLM');
    expect(await names()).toEqual(['Tape Line', 'Looms', 'Printing', 'Admin']);
  });

  it('TC-MP04-02 a cost centre can be added and deactivated; a duplicate name is refused', async () => {
    const c = await api.accounts.createCostCentre({ name: '  Baling ' });
    expect(c).toMatchObject({ name: 'Baling', plant: 'PLX', active: true });
    expect(await names()).toContain('Baling');
    await expect(api.accounts.createCostCentre({ name: 'admin' })).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'name' } });
    await expect(api.accounts.createCostCentre({ name: ' ' })).rejects.toMatchObject({ code: 'VALIDATION' });

    await api.accounts.deactivateCostCentre(c.id);
    expect(await names()).not.toContain('Baling');
    expect(await names({ includeInactive: true })).toContain('Baling');
    await api.accounts.reactivateCostCentre(c.id);
    expect(await names()).toContain('Baling');

    asRole('AC', 'PLM');
    expect(await names()).not.toContain('Baling');
    await expect(api.accounts.deactivateCostCentre(c.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('TC-MP04-03 only Accounts roles manage cost centres', async () => {
    asRole('GS');
    await expect(api.accounts.createCostCentre({ name: 'Gate' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('TC-MP04-04 allocation by amount must add up to the taxable value exactly', async () => {
    const { cc, draft } = await setup();
    const split = (a: number, b: number) => ({ mode: 'AMOUNT' as const, lines: [{ costCentreId: cc['Washing Line'], value: a }, { costCentreId: cc['Admin'], value: b }] });
    await expect(api.accounts.saveExpense(draft({ costAllocation: split(600, 399.99) })))
      .rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'costAllocation' } });
    await expect(api.accounts.saveExpense(draft({ costAllocation: split(600, 400.01) }))).rejects.toMatchObject({ code: 'VALIDATION' });
    const v = await api.accounts.saveExpense(draft({ costAllocation: split(600, 400) }));
    expect(v.costAllocation).toEqual({
      mode: 'AMOUNT',
      lines: [{ costCentreId: cc['Washing Line'], value: 600, amount: 600 }, { costCentreId: cc['Admin'], value: 400, amount: 400 }],
    });
  });

  it('TC-MP04-05 allocation by % must total 100 and is rounded to the paisa, summing to the taxable value', async () => {
    const { cc, draft } = await setup();
    const thirds = { mode: 'PCT' as const, lines: [
      { costCentreId: cc['Washing Line'], value: 33.33 }, { costCentreId: cc['Fibre Line'], value: 33.33 }, { costCentreId: cc['Admin'], value: 33.34 },
    ] };
    // Taxable 1000.01 does not divide evenly.
    const v = await api.accounts.saveExpense(draft({ lines: [line({ rate: 1000.01 })], costAllocation: thirds }));
    expect(v.costAllocation!.lines.map((l) => l.amount)).toEqual([333.3, 333.3, 333.41]);
    await expect(api.accounts.saveExpense(draft({ costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Admin'], value: 99.99 }] } })))
      .rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'costAllocation' } });
  });

  it('TC-MP04-06 an allocation line needs an active cost centre of the plant, used once, with a value above 0', async () => {
    const { cc, draft } = await setup();
    const one = (costCentreId: string, value = 1000) => draft({ costAllocation: { mode: 'AMOUNT', lines: [{ costCentreId, value }] } });
    const extra = await api.accounts.createCostCentre({ name: 'Old line' });
    await api.accounts.deactivateCostCentre(extra.id);
    await expect(api.accounts.saveExpense(one(extra.id))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(api.accounts.saveExpense(one('nope'))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(api.accounts.saveExpense(draft({ costAllocation: { mode: 'AMOUNT', lines: [
      { costCentreId: cc['Admin'], value: 500 }, { costCentreId: cc['Admin'], value: 500 }] } }))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(api.accounts.saveExpense(draft({ costAllocation: { mode: 'AMOUNT', lines: [
      { costCentreId: cc['Admin'], value: 1000 }, { costCentreId: cc['Fibre Line'], value: 0 }] } }))).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP04-07 a voucher with no allocation is allowed; posting keeps the allocation', async () => {
    const { cc, draft, book } = await setup();
    const plain = await api.accounts.saveExpense(draft({ costAllocation: { mode: 'AMOUNT', lines: [] } }));
    expect(plain.costAllocation).toBeUndefined();
    const v = await book({ costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Admin'], value: 100 }] } });
    expect(v.status).toBe('POSTED');
    expect(v.costAllocation!.lines).toEqual([{ costCentreId: cc['Admin'], value: 100, amount: 1000 }]);
  });

  it('TC-MP04-08 the summary totals posted vouchers per cost centre for a date range, with Unallocated and drill-down', async () => {
    const { cc, draft, book } = await setup();
    const a = await book({ costAllocation: { mode: 'AMOUNT', lines: [{ costCentreId: cc['Washing Line'], value: 700 }, { costCentreId: cc['Admin'], value: 300 }] } });
    const b = await book({ date: '2026-12-21', lines: [line({ rate: 500 })], costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Washing Line'], value: 100 }] } });
    const c = await book({ date: '2026-12-22', lines: [line({ rate: 250 })] });
    await book({ date: '2026-11-30' }); // outside the range
    await api.accounts.saveExpense(draft({ costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Admin'], value: 100 }] } })); // Open: not in books

    const s = await api.accounts.costCentreSummary({ from: '2026-12-01', to: '2026-12-31' });
    const row = (name: string) => s.rows.find((r) => r.name === name)!;
    expect(s.rows.map((r) => [r.name, r.total])).toEqual([
      ['Washing Line', 1200], ['Fibre Line', 0], ['Admin', 300], ['Unallocated', 250],
    ]);
    expect(s.total).toBe(1750);
    expect(row('Washing Line').vouchers.map((v) => [v.no, v.amount, v.href])).toEqual([
      [a.no, 700, `/accounts/vouchers/${a.id}`], [b.no, 500, `/accounts/vouchers/${b.id}`],
    ]);
    expect(row('Unallocated')).toMatchObject({ costCentreId: null, vouchers: [{ voucherId: c.id, billNo: c.expense!.billNo, party: 'Hill View Hotel', amount: 250 }] });
  });

  it('TC-MP04-09 the summary is per plant and shows a deactivated cost centre that has spend', async () => {
    const { cc, book } = await setup();
    await book({ costAllocation: { mode: 'AMOUNT', lines: [{ costCentreId: cc['Fibre Line'], value: 1000 }] } });
    await api.accounts.deactivateCostCentre(cc['Fibre Line']);
    await api.accounts.deactivateCostCentre(cc['Admin']);
    const s = await api.accounts.costCentreSummary({});
    expect(s.rows.map((r) => [r.name, r.total, r.active])).toEqual([['Washing Line', 0, true], ['Fibre Line', 1000, false], ['Unallocated', 0, true]]);
    asRole('PH', 'PLM');
    expect((await api.accounts.costCentreSummary({})).total).toBe(0);
  });

  it('TC-MP04-10 cost centres survive Fresh start; vouchers do not', async () => {
    loadFreshStart();
    asRole('AC');
    expect(await names()).toEqual(['Washing Line', 'Fibre Line', 'Admin']);
    asRole('AC', 'PLM');
    expect(await names()).toEqual(['Tape Line', 'Looms', 'Printing', 'Admin']);
    expect((await api.accounts.costCentreSummary({})).total).toBe(0);
  });
});
