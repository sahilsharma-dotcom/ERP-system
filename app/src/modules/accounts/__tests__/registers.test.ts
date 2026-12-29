import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { transact } from '@/store/db';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';
import type { ExpenseLineInput } from '../types';

// Standard scrap flow: GRN value ₹3,34,875, scrap GST 5% = 16,743.75 (CGST 8,371.88 + SGST 8,371.87).
const GRN = 334875;
const TAX = 16743.75;
const TODAY = '2026-12-23';

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', nos: 1, billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

async function expenseSetup() {
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true,
    gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const expense = async (over: Record<string, unknown> = {}) => {
    const v = await api.accounts.saveExpense({ date: TODAY, billNo: `HV/${Math.random()}`, billDate: '2026-12-18', partyId: party.id,
      debitAccountId: hotel.id, inputType: 'GST_INPUT', lines: [line()], ...over });
    return api.accounts.postExpense(v.id);
  };
  return { hotel, party, expense };
}

async function registeredBill() {
  const { id } = await toApproved({ dealerId: 'D-02' });
  return api.procurement.createBill(id, { supplierInvoiceNo: 'SP/778', supplierInvoiceDate: '2026-12-22' });
}

async function selfInvoice() {
  const { id } = await toApproved({ dealerId: 'D-01', vehicle: 'UK04CD5678' }); // unregistered, Uttarakhand
  return api.procurement.createBill(id);
}

describe('MP-09 Day Book and registers', () => {
  beforeEach(() => dealersOnly());

  it('TC-MP09-01 the Day Book lists every voucher and automatic posting of the date with type, number, party and amount', async () => {
    const bill = await registeredBill();
    await api.procurement.recordPayment(bill.id, { amount: 100000, mode: 'NEFT', reference: 'UTR1' });
    asRole('AC');
    const { party, expense } = await expenseSetup();
    const de = await expense();
    const jv = await api.accounts.createJournal({ date: TODAY, narration: 'Cash deposited', lines: [{ accountId: std('BANK'), debit: 5000 }, { accountId: std('CASH'), credit: 5000 }] });
    await api.accounts.createJournal({ date: '2026-12-22', lines: [{ accountId: std('BANK'), debit: 1 }, { accountId: std('CASH'), credit: 1 }] });

    const book = await api.accounts.dayBook(TODAY);
    expect(book.date).toBe(TODAY);
    expect(book.rows.map((r) => [r.type, r.no, r.party, r.amount, r.auto])).toEqual([
      ['PB', 'PLX/PB/26-27/0001', 'Sharma Plastics', GRN + TAX, true],
      ['PV', 'PLX/PV/26-27/0001', 'Sharma Plastics', 100000, true],
      ['DE', 'PLX/DE/26-27/0001', party.name, 1120, false],
      ['JV', jv.no, undefined, 5000, false],
    ]);
    expect(book.rows[2].href).toBe(`/accounts/vouchers/${de.id}`);
    expect(book.rows[0].href).toBe(`/procurement/bills/${bill.id}`);
    expect(book.total).toBe(GRN + TAX + 100000 + 1120 + 5000);
    expect((await api.accounts.dayBook('2026-12-22')).rows).toHaveLength(1);
  });

  it('TC-MP09-02 the GST input register includes Purchase bills, Self-invoices and Direct expenses; Input = N lines are not eligible', async () => {
    const bill = await registeredBill();
    const siv = await selfInvoice();
    asRole('AC');
    const { party, expense } = await expenseSetup();
    const de = await expense({ billNo: 'HV/7', lines: [line(), line({ item: 'Liquor', billQty: 1, rate: 300, gstRate: 18, input: false })] });
    await expense({ billNo: 'HV/8', date: '2026-11-30' }); // previous month

    const reg = await api.accounts.gstInputRegister('2026-12');
    expect(reg.rows.map((r) => ({ src: r.sourceType, no: r.no, party: r.party, gstin: r.gstin, billNo: r.billNo, billDate: r.billDate, taxable: r.taxable, cgst: r.cgst, sgst: r.sgst, igst: r.igst, rcm: r.rcm, eligible: r.eligible }))).toEqual([
      { src: 'PB', no: bill.billNo, party: 'Sharma Plastics', gstin: '05AABCS1234F1Z5', billNo: 'SP/778', billDate: '2026-12-22', taxable: GRN, cgst: 8371.88, sgst: 8371.87, igst: 0, rcm: false, eligible: true },
      { src: 'SIV', no: siv.billNo, party: 'Gupta Traders', gstin: undefined, billNo: siv.billNo, billDate: TODAY, taxable: GRN, cgst: 8371.88, sgst: 8371.87, igst: 0, rcm: true, eligible: true },
      { src: 'DE', no: de.no, party: party.name, gstin: '05ABCDE1234F1Z5', billNo: 'HV/7', billDate: '2026-12-18', taxable: 1000, cgst: 60, sgst: 60, igst: 0, rcm: false, eligible: true },
      { src: 'DE', no: de.no, party: party.name, gstin: '05ABCDE1234F1Z5', billNo: 'HV/7', billDate: '2026-12-18', taxable: 300, cgst: 27, sgst: 27, igst: 0, rcm: false, eligible: false },
    ]);
    expect(reg.totals).toMatchObject({ taxable: GRN * 2 + 1300, cgst: 16743.76 + 87, sgst: 16743.74 + 87, igst: 0, eligibleTax: TAX * 2 + 120, ineligibleTax: 54 });

    // The eligible tax is exactly what was debited to the GST input accounts in the month.
    const inputs = await Promise.all((['CGST_IN', 'SGST_IN', 'IGST_IN'] as const).map((c) => api.accounts.statement({ accountId: std(c), from: '2026-12-01', to: '2026-12-31' })));
    expect(inputs.reduce((s, x) => s + x.totalDebit, 0)).toBeCloseTo(reg.totals.eligibleTax, 2);
  });

  it('TC-MP09-03 the RCM register lists the reverse-charge tax and totals the RCM payable balance for the month', async () => {
    const siv = await selfInvoice();
    await registeredBill(); // not RCM
    asRole('AC');
    const { expense } = await expenseSetup();
    const de = await expense({ lines: [line({ billQty: 1, rate: 1000, gstRate: 5, rcm: true, input: true }), line({ item: 'Food' })] });
    await expense({ date: '2026-11-15', lines: [line({ rcm: true })] }); // previous month

    const reg = await api.accounts.rcmRegister('2026-12');
    expect(reg.rows.map((r) => [r.sourceType, r.no, r.taxable, r.cgst, r.sgst, r.igst, r.tax])).toEqual([
      ['SIV', siv.billNo, GRN, 8371.88, 8371.87, 0, TAX],
      ['DE', de.no, 1000, 25, 25, 0, 50],
    ]);
    expect(reg.totals.tax).toBe(TAX + 50);
    const rcm = await api.accounts.statement({ accountId: std('RCM_PAYABLE'), from: '2026-12-01', to: '2026-12-31' });
    expect(rcm.totalCredit - rcm.totalDebit).toBeCloseTo(reg.totals.tax, 2);
    expect((await api.accounts.rcmRegister('2026-11')).totals.tax).toBe(120);
  });

  it('TC-MP09-04 registers follow the plant and need an accounts role', async () => {
    asRole('AC');
    const { expense } = await expenseSetup();
    await expense();
    asRole('AC', 'PLM');
    expect((await api.accounts.dayBook(TODAY)).rows).toHaveLength(0);
    expect((await api.accounts.gstInputRegister('2026-12')).rows).toHaveLength(0);
    asRole('GS');
    await expect(api.accounts.dayBook(TODAY)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('TC-MP09-05 a cancelled voucher is struck through in the Day Book with zero effect and left out of the registers', async () => {
    asRole('AC');
    const { expense } = await expenseSetup();
    const keep = await expense({ lines: [line({ rcm: true })] });
    const gone = await expense({ lines: [line({ rcm: true })] });
    cancelVoucher(gone.id);

    const book = await api.accounts.dayBook(TODAY);
    expect(book.rows.map((r) => [r.no, r.cancelled])).toEqual([[keep.no, false], [gone.no, true]]);
    expect(book.total).toBe(1120);
    expect((await api.accounts.gstInputRegister('2026-12')).rows.map((r) => r.no)).toEqual([keep.no]);
    expect((await api.accounts.rcmRegister('2026-12')).rows.map((r) => r.no)).toEqual([keep.no]);
  });
});

/** Ticket 05 owns voucher cancel; until it lands, mark the status the way cancel will. */
function cancelVoucher(id: string) {
  transact((db) => { db.vouchers[id].status = 'CANCELLED'; });
}
