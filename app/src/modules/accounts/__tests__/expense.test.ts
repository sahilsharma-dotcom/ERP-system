import { api } from '@/api';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const vendor = (name: string, gstin: string) =>
  api.parties.create({ name, type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin,
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: gstin.slice(0, 2) } });

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', nos: 1, billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

const closing = async (accountId: string) => (await api.accounts.statement({ accountId })).closing;

async function setup(gstin = '05ABCDE1234F1Z5') {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await vendor('Hill View Hotel', gstin);
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], ...over,
  });
  return { hotel, party, partyAcc: api.accounts.partyAccountId(party.id), draft };
}

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);

describe('MP-02 Direct expense', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP02-01 an expense account with a default HSN/SAC and GST rate pre-fills a new line', async () => {
    const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
    expect(await api.accounts.expenseLineDefaults(hotel.id)).toEqual({ hsnSac: '996311', gstRate: 12 });
    const plain = await api.accounts.create({ name: 'Sundry Expenses', head: 'EXPENSES' });
    expect(await api.accounts.expenseLineDefaults(plain.id)).toEqual({ hsnSac: '', gstRate: 0 });
  });

  it('TC-MP02-02 an Open voucher has no postings; posting numbers it and posts CGST+SGST for an in-state party', async () => {
    const { hotel, partyAcc, draft } = await setup();
    const open = await api.accounts.saveExpense(draft());
    expect(open).toMatchObject({ type: 'DE', status: 'OPEN' });
    expect(open.no).toBeUndefined();
    expect(await closing(hotel.id)).toBe(0);
    expect(await closing(partyAcc)).toBe(0);

    const posted = await api.accounts.postExpense(open.id);
    expect(posted).toMatchObject({ status: 'POSTED', no: 'PLX/DE/26-27/0001' });
    expect(await closing(hotel.id)).toBe(1000);
    expect(await closing(std('CGST_IN'))).toBe(60);
    expect(await closing(std('SGST_IN'))).toBe(60);
    expect(await closing(std('IGST_IN'))).toBe(0);
    expect(await closing(partyAcc)).toBe(-1120);
    const row = (await api.accounts.statement({ accountId: partyAcc })).rows[0];
    expect(row).toMatchObject({ voucherNo: 'PLX/DE/26-27/0001', href: `/accounts/vouchers/${open.id}`, credit: 1120 });
  });

  it('TC-MP02-03 an out-of-state party is taxed IGST', async () => {
    const { hotel, partyAcc, draft } = await setup('07ABCDE1234F1Z5');
    const v = await api.accounts.postExpense((await api.accounts.saveExpense(draft())).id);
    expect(v.expense!.lines[0].taxType).toBe('IGST');
    expect(await closing(std('IGST_IN'))).toBe(120);
    expect(await closing(std('CGST_IN'))).toBe(0);
    expect(await closing(hotel.id)).toBe(1000);
    expect(await closing(partyAcc)).toBe(-1120);
  });

  it('TC-MP02-04 an RCM line with Input = Y posts the RCM liability and a matching input credit', async () => {
    const { hotel, partyAcc, draft } = await setup();
    const v = await api.accounts.saveExpense(draft({ lines: [line({ billQty: 1, rate: 1000, gstRate: 5, rcm: true, input: true })] }));
    expect(v.expense!.totals).toMatchObject({ taxable: 1000, cgst: 25, sgst: 25, rcmLiability: 50, net: 1000 });
    await api.accounts.postExpense(v.id);
    expect(await closing(hotel.id)).toBe(1000);
    expect(await closing(std('CGST_IN'))).toBe(25);
    expect(await closing(std('SGST_IN'))).toBe(25);
    expect(await closing(std('RCM_PAYABLE'))).toBe(-50);
    expect(await closing(partyAcc)).toBe(-1000);
  });

  it('TC-MP02-05 an RCM line with Input = N posts the liability and puts the tax into the expense', async () => {
    const { hotel, partyAcc, draft } = await setup();
    await api.accounts.postExpense((await api.accounts.saveExpense(draft({ lines: [line({ billQty: 1, rate: 1000, gstRate: 5, rcm: true, input: false })] }))).id);
    expect(await closing(hotel.id)).toBe(1050);
    expect(await closing(std('RCM_PAYABLE'))).toBe(-50);
    expect(await closing(std('CGST_IN'))).toBe(0);
    expect(await closing(partyAcc)).toBe(-1000);
  });

  it('TC-MP02-06 Input = N lines (or a No Input voucher) add the tax to the expense cost', async () => {
    const { hotel, partyAcc, draft } = await setup();
    await api.accounts.postExpense((await api.accounts.saveExpense(draft({ lines: [line({ input: false })] }))).id);
    expect(await closing(hotel.id)).toBe(1120);
    expect(await closing(std('CGST_IN'))).toBe(0);
    expect(await closing(partyAcc)).toBe(-1120);

    const v = await api.accounts.saveExpense(draft({ billNo: 'HV/102', inputType: 'NO_INPUT', lines: [line({ input: true })] }));
    expect(v.expense!.lines[0].input).toBe(false);
    await api.accounts.postExpense(v.id);
    expect(await closing(hotel.id)).toBe(2240);
    expect(await closing(std('SGST_IN'))).toBe(0);
  });

  it('TC-MP02-07 Pack % and Disc % per line; Item Total shows taxable, each tax, RCM liability and net', async () => {
    const { hotel, partyAcc, draft } = await setup();
    const v = await api.accounts.saveExpense(draft({ lines: [
      line({ item: 'Bearings', billQty: 10, rate: 100, discPct: 10, packPct: 5, gstRate: 18 }),
      line({ item: 'Fitting labour', billQty: 1, rate: 200, gstRate: 5, rcm: true }),
    ] }));
    expect(v.expense!.lines[0]).toMatchObject({ amount: 1000, discAmt: 100, packAmt: 45, taxable: 945, cgst: 85.05, sgst: 85.05, tax: 170.1 });
    expect(v.expense!.totals).toEqual({ taxable: 1145, cgst: 90.05, sgst: 90.05, igst: 0, rcmLiability: 10, inputCredit: 180.1, net: 1315.1 });
    await api.accounts.postExpense(v.id);
    expect(await closing(hotel.id)).toBe(1145);
    expect(await closing(partyAcc)).toBe(-1315.1);
    expect(await closing(std('RCM_PAYABLE'))).toBe(-10);
  });

  it('TC-MP02-08 the same party cannot book the same Bill No twice in a financial year', async () => {
    const { draft } = await setup();
    const first = await api.accounts.saveExpense(draft());
    await expect(api.accounts.saveExpense(draft({ billNo: ' hv/101 ' }))).rejects.toMatchObject({ code: 'DUPLICATE_BILL' });
    await api.accounts.postExpense(first.id);
    await expect(api.accounts.saveExpense(draft())).rejects.toMatchObject({ code: 'DUPLICATE_BILL' });
    // Re-saving the voucher itself is not a duplicate; another party or the next FY is fine.
    const other = await vendor('Lake Side Inn', '05AAAAA1111A1Z5');
    await expect(api.accounts.saveExpense(draft({ partyId: other.id }))).resolves.toMatchObject({ status: 'OPEN' });
    await expect(api.accounts.saveExpense(draft({ billDate: '2027-04-02', date: '2027-04-02' }))).resolves.toMatchObject({ status: 'OPEN' });
  });

  it('TC-MP02-09 Bill From fills address, GSTIN, PAN and state; Credit A/c defaults to the party; Ship From is kept apart', async () => {
    const { party, partyAcc, draft } = await setup();
    expect(await api.accounts.billFromDetails(party.id)).toMatchObject({
      name: 'Hill View Hotel', address: '12 Civil Lines, Rudrapur', gstin: '05ABCDE1234F1Z5', pan: 'ABCDE1234F', stateCode: '05', stateName: 'Uttarakhand',
    });
    const branch = await vendor('Hill View Hotel (Nainital)', '05ABCDE1234F2Z4');
    const v = await api.accounts.saveExpense(draft({ shipFromPartyId: branch.id }));
    expect(v.expense!.creditAccountId).toBe(partyAcc);
    expect(v.expense!.billFrom.partyId).toBe(party.id);
    expect(v.expense!.shipFrom?.name).toBe('Hill View Hotel (Nainital)');

    const cashPaid = await api.accounts.saveExpense(draft({ billNo: 'HV/103', creditAccountId: std('CASH') }));
    await api.accounts.postExpense(cashPaid.id);
    expect(await closing(std('CASH'))).toBe(-1120);
    expect(await closing(partyAcc)).toBe(0);
  });

  it('TC-MP02-10 an Open voucher can be edited; a posted one cannot be posted or edited again', async () => {
    const { hotel, draft } = await setup();
    const open = await api.accounts.saveExpense(draft());
    await api.accounts.saveExpense({ ...draft({ lines: [line({ billQty: 3 })] }), id: open.id });
    const posted = await api.accounts.postExpense(open.id);
    expect(await closing(hotel.id)).toBe(1500);
    await expect(api.accounts.postExpense(posted.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    await expect(api.accounts.saveExpense({ ...draft(), id: posted.id })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect((await api.accounts.vouchers({ type: 'DE' })).map((v) => v.no)).toEqual(['PLX/DE/26-27/0001']);
  });

  it('TC-MP02-11 a new service vendor added from the voucher can be the Bill From', async () => {
    const v = await api.parties.create({ name: 'Kumaon Transport', type: 'supplier', kind: 'SERVICE', town: 'Haldwani', gstRegistered: false });
    const freight = await api.accounts.create({ name: 'Freight Inward', head: 'EXPENSES' });
    const x = await api.accounts.saveExpense({ date: '2026-12-20', billNo: 'KT-9', billDate: '2026-12-20', partyId: v.id, debitAccountId: freight.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Freight', billQty: 1, rate: 2500, gstRate: 5, rcm: true, input: true }] });
    expect(x.expense!.billFrom).toMatchObject({ name: 'Kumaon Transport', stateCode: '05' });
    expect(x.expense!.billFrom.gstin).toBeUndefined();
  });
});
