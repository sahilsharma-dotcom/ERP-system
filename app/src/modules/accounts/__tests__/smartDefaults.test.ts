import { api } from '@/api';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', billQty: 1, rate: 1000, gstRate: 12, rcm: false, input: true, ...over });

async function setup() {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const freight = await api.accounts.create({ name: 'Freight Inward', head: 'EXPENSES', hsnSac: '996511', gstRate: 5 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5',
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const cc = Object.fromEntries((await api.accounts.costCentres()).map((c) => [c.name, c.id]));
  let n = 0;
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: `HV/${++n}`, billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], ...over,
  });
  const book = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await api.accounts.saveExpense(draft(over))).id);
  return { hotel, freight, party, cc, draft, book };
}

describe('MP-19 Smart defaults', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP19-01 defaults come from the party\'s most recent posted voucher', async () => {
    const { hotel, freight, party, cc, book, draft } = await setup();
    await book({ date: '2026-12-10', debitAccountId: hotel.id, lines: [line({ hsnSac: '996311', gstRate: 12 })] });
    const last = await book({
      date: '2026-12-15', debitAccountId: freight.id, lines: [line({ item: 'Freight', hsnSac: '996791', gstRate: 18 })],
      costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Washing Line'], value: 60 }, { costCentreId: cc.Admin, value: 40 }] },
    });
    // A later Open voucher and a cancelled one don't count: only posted vouchers.
    await api.accounts.saveExpense(draft({ date: '2026-12-22', debitAccountId: hotel.id, lines: [line({ gstRate: 5 })] }));
    const cancelled = await book({ date: '2026-12-21', debitAccountId: hotel.id, lines: [line({ gstRate: 28 })] });
    await api.accounts.cancelVoucher(cancelled.id, 'Keyed twice');

    const h = await api.accounts.expenseHints(party.id);
    expect(h.defaults).toEqual({
      source: 'HISTORY', voucherId: last.id, voucherNo: last.no,
      debitAccountId: freight.id, hsnSac: '996791', gstRate: 18,
      costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Washing Line'], value: 60 }, { costCentreId: cc.Admin, value: 40 }] },
    });
  });

  it('TC-MP19-02 an amount split becomes a % split, so it fits a new bill of any size', async () => {
    const { party, cc, book } = await setup();
    await book({ lines: [line({ rate: 3000 })], costAllocation: { mode: 'AMOUNT', lines: [{ costCentreId: cc['Fibre Line'], value: 1000 }, { costCentreId: cc.Admin, value: 2000 }] } });
    const h = await api.accounts.expenseHints(party.id);
    expect(h.defaults?.costAllocation).toEqual({ mode: 'PCT', lines: [{ costCentreId: cc['Fibre Line'], value: 33.33 }, { costCentreId: cc.Admin, value: 66.67 }] });
  });

  it('TC-MP19-03 a party with no history has no voucher defaults (the expense account\'s defaults apply)', async () => {
    const { party, hotel } = await setup();
    const h = await api.accounts.expenseHints(party.id);
    expect(h.defaults).toBeUndefined();
    expect(h.historyCount).toBe(0);
    expect(await api.accounts.expenseLineDefaults(hotel.id)).toEqual({ hsnSac: '996311', gstRate: 12 });
  });

  it('TC-MP19-04 an inactive account or cost centre is not suggested', async () => {
    const { party, freight, cc, book } = await setup();
    await book({ debitAccountId: freight.id, costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc.Admin, value: 100 }] } });
    await api.accounts.deactivate(freight.id);
    await api.accounts.deactivateCostCentre(cc.Admin);
    const h = await api.accounts.expenseHints(party.id);
    expect(h.defaults).toMatchObject({ source: 'HISTORY', hsnSac: '996311', gstRate: 12 });
    expect(h.defaults?.debitAccountId).toBeUndefined();
    expect(h.defaults?.costAllocation).toBeUndefined();
  });
});

describe('MP-19 Mistake catcher', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP19-05 an amount 10x the party\'s usual is warned about', async () => {
    const { party, book } = await setup();
    for (const rate of [1000, 1200, 900]) await book({ lines: [line({ rate })] });
    // Usual = median net of posted vouchers: 1,000 + 12% = 1,120.
    const h = await api.accounts.expenseHints(party.id);
    expect(h.usualNet).toBe(1120);
    const at = (net: number) => api.accounts.expenseWarnings({ partyId: party.id, billDate: '2026-12-20', net });
    expect(await at(11199)).toEqual([]);
    expect(await at(11200)).toEqual([{ code: 'AMOUNT_UNUSUAL', field: 'net', message: expect.stringMatching(/10× .*usual.*1,120/) }]);
  });

  it('TC-MP19-06 a Bill Date in the future or more than 6 months old is warned about', async () => {
    const { party } = await setup();
    const at = (billDate: string) => api.accounts.expenseWarnings({ partyId: party.id, billDate, net: 100 });
    // Today is 23-Dec-2026 in tests.
    expect(await at('2026-12-23')).toEqual([]);
    expect(await at('2026-12-24')).toEqual([{ code: 'BILL_DATE_FUTURE', field: 'billDate', message: expect.stringMatching(/future/) }]);
    expect(await at('2026-06-23')).toEqual([]);
    expect(await at('2026-06-22')).toEqual([{ code: 'BILL_DATE_OLD', field: 'billDate', message: expect.stringMatching(/more than 6 months/) }]);
  });

  it('TC-MP19-07 a GSTIN state that doesn\'t match the address is warned about', async () => {
    const p = await api.parties.create({ name: 'Delhi Movers', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '07ABCDE1234F1Z3',
      billingAddress: { line1: '4 Kashipur Road', city: 'Rudrapur', stateCode: '05' } });
    expect(await api.accounts.expenseWarnings({ partyId: p.id, billDate: '2026-12-20', net: 100 })).toEqual([
      { code: 'GSTIN_STATE_MISMATCH', field: 'partyId', message: expect.stringMatching(/GSTIN.*Delhi.*address.*Uttarakhand/) },
    ]);
  });

  it('TC-MP19-08 warnings never block saving or posting', async () => {
    const { party, book, draft } = await setup();
    await book();
    const big = draft({ billDate: '2027-01-05', lines: [line({ rate: 50000 })] });
    expect((await api.accounts.expenseWarnings({ partyId: party.id, billDate: big.billDate, net: 56000 })).map((w) => w.code))
      .toEqual(['AMOUNT_UNUSUAL', 'BILL_DATE_FUTURE']);
    const v = await api.accounts.saveExpense(big);
    expect(v.status).toBe('OPEN');
    // Only the duplicate guard blocks.
    await expect(api.accounts.saveExpense({ ...big, billNo: 'HV/1' })).rejects.toMatchObject({ code: 'DUPLICATE_BILL' });
  });
});
