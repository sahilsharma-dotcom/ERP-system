import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { currentRole } from '@/store/session';
import type { Voucher } from '../types';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

// Standard flow: GRN value ₹3,34,875; scrap GST 5% → registered dealer's bill ₹3,51,618.75; self-invoice ₹3,34,875.
const PB_TOTAL = 351618.75;
const SIV_TOTAL = 334875;

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const party = (id: string) => api.accounts.partyAccountId(id);
const statementOf = (accountId: string) => api.accounts.statement({ accountId });

beforeEach(() => dealersOnly());

async function billFor(dealerId: string, vehicle: string, invNo = 'SP/1') {
  const { id } = await toApproved({ dealerId, vehicle });
  return dealerId === 'D-02'
    ? api.procurement.createBill(id, { supplierInvoiceNo: invNo, supplierInvoiceDate: '2026-12-23' })
    : api.procurement.createBill(id);
}

/** A posted Direct Expense voucher (ticket 02) from the party: ₹10,000 + 18% GST = ₹11,800 owed. */
async function postedExpense(partyId: string, billNo = 'HV/101'): Promise<Voucher> {
  const prev = currentRole();
  asRole('AC');
  const acc = (await api.accounts.list({ q: 'Repairs' }))[0] ?? (await api.accounts.create({ name: 'Repairs & Maintenance', head: 'EXPENSES' }));
  const open = await api.accounts.saveExpense({
    date: '2026-12-20', billNo, billDate: '2026-12-18', partyId, debitAccountId: acc.id, inputType: 'GST_INPUT',
    lines: [{ item: 'Pump repair', hsnSac: '998719', billQty: 1, rate: 10000, gstRate: 18, rcm: false, input: true }],
  });
  const v = await api.accounts.postExpense(open.id);
  asRole(prev);
  return v;
}

describe('MP-08 Payment voucher against bills', () => {
  it('TC-MP08-01 the party\'s open bills and expense vouchers are listed with outstanding amounts', async () => {
    const b1 = await billFor('D-02', 'UK06AB1001', 'SP/1');
    const b2 = await billFor('D-02', 'UK06AB1002', 'SP/2');
    await billFor('D-01', 'UK06AB1003'); // another dealer: not listed
    await api.procurement.recordPayment(b2.id, { amount: 1618.75, mode: 'CASH' });
    const de = await postedExpense('D-02');

    asRole('AC');
    const items = await api.accounts.openItems('D-02');
    expect(items).toEqual([
      expect.objectContaining({ type: 'DE', id: de.id, no: 'PLX/DE/26-27/0001', billRef: 'HV/101', total: 11800, adjusted: 0, outstanding: 11800 }),
      expect.objectContaining({ type: 'PB', id: b1.id, no: b1.billNo, total: PB_TOTAL, adjusted: 0, outstanding: PB_TOTAL }),
      expect.objectContaining({ type: 'PB', id: b2.id, no: b2.billNo, total: PB_TOTAL, adjusted: 1618.75, outstanding: 350000 }),
    ]);
  });

  it('TC-MP08-02 a bank Payment voucher adjusts a bill in full; the remainder stays on account', async () => {
    const bill = await billFor('D-02', 'UK06AB1001');
    asRole('AC');
    const v = await api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'NEFT', reference: 'UTR777', amount: 400000,
      adjustments: [{ type: 'PB', id: bill.id, amount: PB_TOTAL }],
    });
    expect(v).toMatchObject({ type: 'PV', status: 'POSTED', no: 'PLX/PV/26-27/0001', date: '2026-12-23' });
    expect(v.payment).toMatchObject({ partyId: 'D-02', mode: 'NEFT', reference: 'UTR777', accountId: std('BANK'), amount: 400000, onAccount: 48381.25 });
    expect(v.payment!.adjustments).toEqual([expect.objectContaining({ type: 'PB', id: bill.id, no: bill.billNo, amount: PB_TOTAL })]);

    const sup = await statementOf(party('D-02'));
    expect(sup.rows.map((r) => [r.sourceType, r.debit, r.credit])).toEqual([['PB', 0, PB_TOTAL], ['PV', 400000, 0]]);
    expect(sup.closing).toBe(48381.25); // advance: the party now owes us
    expect((await statementOf(std('BANK'))).closing).toBe(-400000);
    expect(await api.accounts.openItems('D-02')).toEqual([]);
  });

  it('TC-MP08-03 adjusting more than a bill\'s outstanding, or more than the voucher amount, is refused and posts nothing', async () => {
    const bill = await billFor('D-02', 'UK06AB1001');
    asRole('AC');
    const base = { partyId: 'D-02', date: '2026-12-23', mode: 'CASH' as const };
    await expect(api.accounts.createPayment({ ...base, amount: PB_TOTAL + 10, adjustments: [{ type: 'PB', id: bill.id, amount: PB_TOTAL + 10 }] }))
      .rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'adjustments' } });
    await expect(api.accounts.createPayment({ ...base, amount: 1000, adjustments: [{ type: 'PB', id: bill.id, amount: 2000 }] }))
      .rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'adjustments' } });
    await expect(api.accounts.createPayment({ ...base, amount: 1000, mode: 'NEFT', adjustments: [] }))
      .rejects.toMatchObject({ details: { field: 'reference' } });

    expect(await api.accounts.vouchers({ type: 'PV' })).toEqual([]);
    expect((await statementOf(std('CASH'))).rows).toEqual([]);
    expect((await api.procurement.bill(bill.id)).bill).toMatchObject({ paymentStatus: 'PENDING', payments: [] });
  });

  it('TC-MP08-04 a bill paid through a Payment voucher shows the same part-paid / paid status as a bill payment', async () => {
    const viaVoucher = await billFor('D-02', 'UK06AB1001', 'SP/1');
    const viaBill = await billFor('D-02', 'UK06AB1002', 'SP/2');
    asRole('AC');
    await api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CHEQUE', reference: 'CHQ 0042', amount: 100000, adjustments: [{ type: 'PB', id: viaVoucher.id, amount: 100000 }] });
    await api.procurement.recordPayment(viaBill.id, { amount: 100000, mode: 'CHEQUE', reference: 'CHQ 0042', date: '2026-12-23' });

    const a = (await api.procurement.bill(viaVoucher.id)).bill;
    const b = (await api.procurement.bill(viaBill.id)).bill;
    expect(a.paymentStatus).toBe('PART_PAID');
    expect(a.paymentStatus).toBe(b.paymentStatus);
    expect(a.payments).toEqual([expect.objectContaining({ amount: 100000, mode: 'CHEQUE', reference: 'CHQ 0042', date: '2026-12-23' })]);
    const dues = await api.procurement.dues({ dealerId: 'D-02' });
    expect(dues.map((d) => [d.billNo, d.balance, d.paymentStatus])).toEqual([[a.billNo, 251618.75, 'PART_PAID'], [b.billNo, 251618.75, 'PART_PAID']]);

    await api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-24', mode: 'CASH', amount: 251618.75, adjustments: [{ type: 'PB', id: viaVoucher.id, amount: 251618.75 }] });
    const paid = (await api.procurement.bill(viaVoucher.id)).bill;
    expect(paid.paymentStatus).toBe('PAID');
    expect((await api.procurement.receipt(paid.scrapReceiptId!)).receipt.status).toBe('PAID');
  });

  it('TC-MP08-05 one record of money out: a voucher across two bills and an expense is one PV with one posting set', async () => {
    const b1 = await billFor('D-02', 'UK06AB1001', 'SP/1');
    const b2 = await billFor('D-02', 'UK06AB1002', 'SP/2');
    const de = await postedExpense('D-02');
    asRole('AC');
    const v = await api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'UPI', reference: 'UPI-31', amount: 500000,
      adjustments: [{ type: 'PB', id: b1.id, amount: PB_TOTAL }, { type: 'PB', id: b2.id, amount: 136581.25 }, { type: 'DE', id: de.id, amount: 11800 }],
    });
    expect(v.payment!.onAccount).toBe(0);

    expect((await api.accounts.vouchers({ type: 'PV' })).map((x) => x.id)).toEqual([v.id]);
    const pvRows = (await statementOf(party('D-02'))).rows.filter((r) => r.sourceType === 'PV');
    expect(pvRows).toEqual([expect.objectContaining({ sourceId: v.id, debit: 500000, credit: 0 })]);
    expect((await statementOf(std('BANK'))).rows).toEqual([expect.objectContaining({ sourceId: v.id, credit: 500000 })]);
    expect((await api.procurement.bill(b1.id)).bill.payments).toHaveLength(1);
    expect((await api.procurement.bill(b2.id)).bill.payments).toHaveLength(1);
    expect(await api.accounts.openItems('D-02')).toEqual([expect.objectContaining({ id: b2.id, outstanding: 215037.5 })]);

    // An existing bill payment still raises exactly its own PV, never a second one for the voucher's adjustments.
    await api.procurement.recordPayment(b2.id, { amount: 15037.5, mode: 'CASH' });
    expect(await api.accounts.vouchers({ type: 'PV' })).toHaveLength(2);
    expect((await statementOf(party('D-02'))).rows.filter((r) => r.sourceType === 'PV')).toHaveLength(2);
  });

  it('TC-MP08-06 a cash voucher on account needs no reference and credits Cash; an expense can be paid in part', async () => {
    const de = await postedExpense('D-02');
    asRole('AC');
    const v = await api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 5000, adjustments: [{ type: 'DE', id: de.id, amount: 3000 }] });
    expect(v.payment).toMatchObject({ accountId: std('CASH'), onAccount: 2000 });
    expect((await statementOf(std('CASH'))).closing).toBe(-5000);
    expect(await api.accounts.openItems('D-02')).toEqual([expect.objectContaining({ type: 'DE', adjusted: 3000, outstanding: 8800 })]);
    await expect(api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 9000, adjustments: [{ type: 'DE', id: de.id, amount: 9000 }] }))
      .rejects.toMatchObject({ details: { field: 'adjustments' } });
  });

  it('TC-MP08-07 a draft Payment voucher posts nothing until it is posted', async () => {
    const bill = await billFor('D-01', 'UK06AB1001');
    asRole('AC');
    const draft = await api.accounts.createPayment({ partyId: 'D-01', date: '2026-12-23', mode: 'CASH', amount: 1000, adjustments: [{ type: 'SIV', id: bill.id, amount: 1000 }], post: false });
    expect(draft.status).toBe('OPEN');
    expect(draft.no).toBeUndefined();
    expect((await statementOf(std('CASH'))).rows).toEqual([]);
    expect((await api.procurement.bill(bill.id)).bill.payments).toEqual([]);

    const posted = await api.accounts.postPayment(draft.id);
    expect(posted).toMatchObject({ id: draft.id, status: 'POSTED', no: 'PLX/PV/26-27/0001' });
    expect((await api.procurement.bill(bill.id)).bill).toMatchObject({ paymentStatus: 'PART_PAID', payments: [expect.objectContaining({ amount: 1000 })] });
    expect(await api.accounts.vouchers({ type: 'PV' })).toHaveLength(1);
    expect((await statementOf(party('D-01'))).closing).toBe(-(SIV_TOTAL - 1000));
    await expect(api.accounts.postPayment(draft.id)).rejects.toMatchObject({ code: expect.any(String) });
  });

  it('TC-MP08-08 only Accountant and Plant Head record Payment vouchers; adjustments must be the party\'s own', async () => {
    const other = await billFor('D-01', 'UK06AB1001');
    asRole('PO');
    await expect(api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 10, adjustments: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('AC');
    await expect(api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 10, adjustments: [{ type: 'SIV', id: other.id, amount: 10 }] }))
      .rejects.toMatchObject({ details: { field: 'adjustments' } });
  });

  it('TC-MP08-09 cancelling a Payment voucher that paid bills reverses those bill payments; one against expenses frees them', async () => {
    const b1 = await billFor('D-02', 'UK06AB1001', 'SP/1');
    const b2 = await billFor('D-02', 'UK06AB1002', 'SP/2');
    const de = await postedExpense('D-02');
    await api.procurement.recordPayment(b2.id, { amount: 1618.75, mode: 'CASH' }); // an earlier payment that stays
    asRole('AC');
    const before = (await statementOf(party('D-02'))).closing;
    const billPv = await api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'NEFT', reference: 'UTR1', amount: 400000,
      adjustments: [{ type: 'PB', id: b1.id, amount: PB_TOTAL }, { type: 'PB', id: b2.id, amount: 1000 }],
    });
    expect((await api.procurement.bill(b1.id)).bill.paymentStatus).toBe('PAID');
    await api.accounts.cancelVoucher(billPv.id, 'wrong party');

    expect((await api.accounts.voucher(billPv.id)).status).toBe('CANCELLED');
    expect((await api.procurement.bill(b1.id)).bill).toMatchObject({ paymentStatus: 'PENDING' });
    expect((await api.procurement.bill(b2.id)).bill).toMatchObject({ paymentStatus: 'PART_PAID' });
    expect(await api.accounts.openItems('D-02')).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: b1.id, adjusted: 0, outstanding: PB_TOTAL }),
      expect.objectContaining({ id: b2.id, adjusted: 1618.75, outstanding: 350000 }),
    ]));
    expect((await statementOf(party('D-02'))).closing).toBe(before);
    expect((await statementOf(std('BANK'))).closing).toBe(0);
    // The bills can be paid again.
    asRole('PO');
    await api.procurement.recordPayment(b1.id, { amount: PB_TOTAL, mode: 'CASH' });
    expect((await api.procurement.bill(b1.id)).bill.paymentStatus).toBe('PAID');

    asRole('AC');
    const dePv = await api.accounts.createPayment({ partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 5000, adjustments: [{ type: 'DE', id: de.id, amount: 3000 }] });
    await api.accounts.cancelVoucher(dePv.id, 'duplicate');
    expect(await api.accounts.openItems('D-02')).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'DE', adjusted: 0, outstanding: 11800 })]));
  });

  it('TC-MPRV-04 cancelling the Payment voucher raised by a bill payment reverses that payment; the receipt goes back to Billed', async () => {
    const bill = await billFor('D-01', 'UK06AB1001');
    await api.procurement.recordPayment(bill.id, { amount: SIV_TOTAL, mode: 'CASH' });
    const receiptId = bill.scrapReceiptId!;
    expect((await api.procurement.receipt(receiptId)).receipt.status).toBe('PAID');
    asRole('AC');
    const [pv] = await api.accounts.vouchers({ type: 'PV' });
    await api.accounts.cancelVoucher(pv.id, 'paid the wrong dealer');
    expect((await api.accounts.voucher(pv.id)).status).toBe('CANCELLED');
    expect((await api.procurement.bill(bill.id)).bill.paymentStatus).toBe('PENDING');
    expect((await api.procurement.receipt(receiptId)).receipt.status).toBe('BILLED');
    expect((await statementOf(std('CASH'))).closing).toBe(0);
    expect((await statementOf(party('D-01'))).closing).toBe(-SIV_TOTAL);
  });

  it('TC-MPRV-07 reversing a bill payment in procurement cancels the Payment voucher it raised; one that paid several bills refuses', async () => {
    const bill = await billFor('D-01', 'UK06AB1001');
    await api.procurement.recordPayment(bill.id, { amount: 1000, mode: 'CASH' });
    asRole('PO');
    await api.procurement.reversePayment(bill.id, 0, 'entered twice');
    asRole('AC');
    const [pv] = await api.accounts.vouchers({ type: 'PV' });
    expect(pv).toMatchObject({ status: 'CANCELLED', cancelled: expect.objectContaining({ reason: 'entered twice' }) });
    expect((await statementOf(std('CASH'))).closing).toBe(0);

    asRole('PH');
    const b1 = await billFor('D-02', 'UK06AB1002', 'SP/1');
    const b2 = await billFor('D-02', 'UK06AB1003', 'SP/2');
    asRole('AC');
    const multi = await api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 2000, adjustments: [{ type: 'PB', id: b1.id, amount: 1000 }, { type: 'PB', id: b2.id, amount: 1000 }],
    });
    asRole('PO');
    await expect(api.procurement.reversePayment(b1.id, 0)).rejects.toMatchObject({ code: expect.any(String) });
    expect((await api.procurement.bill(b1.id)).bill.paymentStatus).toBe('PART_PAID');
    expect((await api.accounts.voucher(multi.id)).status).toBe('POSTED');
  });

  it('TC-MPRV-05 a bill payment reversed twice is reversed once', async () => {
    const bill = await billFor('D-01', 'UK06AB1001');
    await api.procurement.recordPayment(bill.id, { amount: 1000, mode: 'CASH' });
    asRole('AC');
    const [pv] = await api.accounts.vouchers({ type: 'PV' });
    await api.accounts.cancelVoucher(pv.id, 'mistake');
    await expect(api.accounts.cancelVoucher(pv.id, 'again')).rejects.toMatchObject({ code: expect.any(String) });
    expect((await api.procurement.bill(bill.id)).bill.paymentStatus).toBe('PENDING');
    expect((await statementOf(std('CASH'))).closing).toBe(0);
  });
});
