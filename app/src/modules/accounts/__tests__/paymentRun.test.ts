import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

// Standard flow: GRN ₹3,34,875 → registered dealer (D-02) bill ₹3,51,618.75; unregistered (D-01) self-invoice ₹3,34,875.
const PB_TOTAL = 351618.75;
const SIV_TOTAL = 334875;
let n = 0;

beforeEach(() => {
  dealersOnly();
  n = 0;
});

/** A bill dated `date` (due the next day: paymentDays = 1). `amount` = billed taxable for D-02. */
async function billFor(dealerId: 'D-01' | 'D-02', date: string, amount?: number) {
  asRole('PH');
  n += 1;
  const { id } = await toApproved({ dealerId, vehicle: `UK06AB${1000 + n}` });
  return dealerId === 'D-02'
    ? api.procurement.createBill(id, { supplierInvoiceNo: `SP/${n}`, supplierInvoiceDate: date, date, amount })
    : api.procurement.createBill(id, { date });
}

const party = (id: string) => api.accounts.partyAccountId(id);
const bank = () => api.accounts.std('PLX', 'BANK');

describe('MP-17 Payment run', () => {
  it('TC-MP17-06 unpaid bills due by the picked date are listed by party; held bills are shown but flagged', async () => {
    const a = await billFor('D-02', '2026-12-10'); // due 11-Dec
    const b = await billFor('D-02', '2026-12-20'); // due 21-Dec
    const c = await billFor('D-01', '2026-12-15'); // due 16-Dec
    await billFor('D-02', '2026-12-23'); // due 24-Dec: not yet due
    const held = await billFor('D-02', '2026-12-12', 340000); // +1.53%: on payment hold
    const paid = await billFor('D-01', '2026-12-11');
    await api.procurement.recordPayment(paid.id, { amount: SIV_TOTAL, mode: 'CASH' });

    asRole('AC');
    const view = await api.accounts.paymentRunCandidates('2026-12-21');
    expect(view.parties.map((p) => [p.partyId, p.bills.map((x) => x.billId)])).toEqual([
      ['D-01', [c.id]],
      ['D-02', [a.id, held.id, b.id]],
    ]);
    const d02 = view.parties.find((p) => p.partyId === 'D-02')!;
    expect(d02.bills.find((x) => x.billId === held.id)).toMatchObject({ held: true, holdStatus: 'PENDING' });
    expect(d02.bills.find((x) => x.billId === a.id)).toMatchObject({ held: false, no: a.billNo, dueDate: '2026-12-11', outstanding: PB_TOTAL });
    expect(d02.payable).toBe(PB_TOTAL * 2); // held bill not counted
  });

  it('TC-MP17-07 a run drafts one Payment voucher per party, adjusted against the ticked bills; posting the run posts them all', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const b = await billFor('D-02', '2026-12-12');
    const c = await billFor('D-01', '2026-12-15');
    await billFor('D-01', '2026-12-16'); // not ticked
    asRole('PH');
    await api.accounts.setPaymentRunThreshold(2000000);

    asRole('AC');
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [a.id, b.id, c.id] });
    expect(run).toMatchObject({ status: 'OPEN', total: PB_TOTAL * 2 + SIV_TOTAL, no: 'PLX/PYR/26-27/0001' });
    const drafts = await api.accounts.vouchers({ type: 'PV' });
    expect(drafts).toHaveLength(2);
    expect(drafts.every((v) => v.status === 'OPEN')).toBe(true);
    const d02 = drafts.find((v) => v.payment!.partyId === 'D-02')!;
    expect(d02.payment).toMatchObject({ mode: 'NEFT', reference: run.no, amount: PB_TOTAL * 2, onAccount: 0 });
    expect(d02.payment!.adjustments.map((x) => [x.id, x.amount])).toEqual([[a.id, PB_TOTAL], [b.id, PB_TOTAL]]);
    expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PENDING'); // drafted, not paid

    const posted = await api.accounts.postPaymentRun(run.id);
    expect(posted.status).toBe('POSTED');
    expect((await api.accounts.vouchers({ type: 'PV' })).every((v) => v.status === 'POSTED')).toBe(true);
    for (const id of [a.id, b.id, c.id]) expect((await api.procurement.bill(id)).bill.paymentStatus).toBe('PAID');
    expect((await api.accounts.statement({ accountId: bank() })).closing).toBe(-(PB_TOTAL * 2 + SIV_TOTAL));
    expect((await api.accounts.statement({ accountId: party('D-02') })).closing).toBe(0);
    // Paid bills drop out of the next run.
    expect((await api.accounts.paymentRunCandidates('2026-12-21')).parties.map((p) => p.bills.length)).toEqual([1]);
  });

  it('TC-MP17-08 a held bill can\'t be ticked; a bill already in an open run can\'t be drafted twice', async () => {
    const ok = await billFor('D-02', '2026-12-10');
    const held = await billFor('D-02', '2026-12-12', 340000);
    asRole('AC');
    await expect(api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [ok.id, held.id] }))
      .rejects.toMatchObject({ code: 'PAYMENT_HOLD' });
    expect(await api.accounts.vouchers({ type: 'PV' })).toEqual([]);
    await expect(api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [] }))
      .rejects.toMatchObject({ code: 'VALIDATION' });

    await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [ok.id] });
    const again = await api.accounts.paymentRunCandidates('2026-12-21');
    expect(again.parties[0].bills.find((x) => x.billId === ok.id)).toMatchObject({ drafted: true });
    await expect(api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [ok.id] }))
      .rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP17-09 a run over the threshold raises a "Payment run" approval; approval posts all its vouchers', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const c = await billFor('D-01', '2026-12-15');
    asRole('AC');
    expect(await api.accounts.paymentRunThreshold()).toBe(500000);
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [a.id, c.id] });
    expect(run).toMatchObject({ status: 'PENDING_APPROVAL', total: PB_TOTAL + SIV_TOTAL, threshold: 500000 });
    const drafts = await api.accounts.vouchers({ type: 'PV' });
    expect(drafts.map((v) => v.status)).toEqual(['PENDING_APPROVAL', 'PENDING_APPROVAL']);
    await expect(api.accounts.postPayment(drafts[0].id)).rejects.toBeDefined();
    await expect(api.accounts.postPaymentRun(run.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    asRole('PH');
    const [ap] = await api.approvals.list({ type: 'PAYMENT_RUN' });
    expect(ap).toMatchObject({ status: 'PENDING', title: 'Payment run', refType: 'PAYMENT_RUN', refId: run.id, keyValue: PB_TOTAL + SIV_TOTAL });
    await api.approvals.approve(ap.id);
    asRole('AC');
    expect((await api.accounts.paymentRun(run.id)).run.status).toBe('POSTED');
    expect((await api.accounts.vouchers({ type: 'PV' })).map((v) => v.status)).toEqual(['POSTED', 'POSTED']);
    expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PAID');
    expect((await api.accounts.statement({ accountId: bank() })).closing).toBe(-(PB_TOTAL + SIV_TOTAL));
  });

  it('TC-MP17-10 rejecting a run posts none of its vouchers; the bills stay unpaid and can go in a new run', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const c = await billFor('D-01', '2026-12-15');
    asRole('AC');
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [a.id, c.id] });
    asRole('PH');
    const [ap] = await api.approvals.list({ type: 'PAYMENT_RUN' });
    await api.approvals.reject(ap.id, 'Pay next week');
    asRole('AC');
    expect((await api.accounts.paymentRun(run.id)).run).toMatchObject({ status: 'REJECTED', voucherIds: [] });
    expect(await api.accounts.vouchers({ type: 'PV' })).toEqual([]);
    expect((await api.accounts.statement({ accountId: bank() })).rows).toEqual([]);
    expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PENDING');
    expect((await api.accounts.paymentRunCandidates('2026-12-21')).parties.flatMap((p) => p.bills).every((x) => !x.drafted)).toBe(true);
  });

  it('TC-MP17-11 approval is atomic: if one voucher can\'t post, none do and the run stays pending', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const c = await billFor('D-01', '2026-12-15');
    asRole('AC');
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [a.id, c.id] });
    asRole('PH');
    await api.procurement.recordPayment(c.id, { amount: 1000, mode: 'CASH' }); // outstanding moved under the draft
    const [ap] = await api.approvals.list({ type: 'PAYMENT_RUN' });
    await expect(api.approvals.approve(ap.id)).rejects.toBeDefined();
    asRole('AC');
    expect((await api.accounts.paymentRun(run.id)).run.status).toBe('PENDING_APPROVAL');
    expect((await api.accounts.vouchers({ type: 'PV' })).filter((v) => v.status === 'POSTED')).toHaveLength(1); // the direct payment's PV only
    expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PENDING');
    asRole('PH');
    expect((await api.approvals.get(ap.id))?.status).toBe('PENDING');
  });

  it('TC-MP17-12 only the Plant Head changes the threshold', async () => {
    asRole('AC');
    await expect(api.accounts.setPaymentRunThreshold(1)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('PH');
    await expect(api.accounts.setPaymentRunThreshold(-1)).rejects.toMatchObject({ code: 'VALIDATION' });
    await api.accounts.setPaymentRunThreshold(250000);
    expect(await api.accounts.paymentRunThreshold()).toBe(250000);
  });
});

describe('MP-RV Cancelling a payment-run voucher', () => {
  it('TC-MPRV-06 cancelling a posted payment-run voucher reverses its bill payments, so the bills are due again', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const b = await billFor('D-02', '2026-12-12');
    asRole('PH');
    await api.accounts.setPaymentRunThreshold(2000000);
    asRole('AC');
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [a.id, b.id] });
    await api.accounts.postPaymentRun(run.id);
    const [pv] = await api.accounts.vouchers({ type: 'PV' });
    expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PAID');

    await api.accounts.cancelVoucher(pv.id, 'bank rejected the transfer');
    for (const id of [a.id, b.id]) expect((await api.procurement.bill(id)).bill.paymentStatus).toBe('PENDING');
    expect((await api.accounts.statement({ accountId: bank() })).closing).toBe(0);
    expect((await api.accounts.statement({ accountId: party('D-02') })).closing).toBe(-PB_TOTAL * 2);
    const view = await api.accounts.paymentRunCandidates('2026-12-21');
    expect(view.parties.find((p) => p.partyId === 'D-02')!.bills.map((x) => [x.billId, x.outstanding])).toEqual([[a.id, PB_TOTAL], [b.id, PB_TOTAL]]);
  });
});

describe('MP-RV Direct expense vouchers in the payment run', () => {
  /** A posted DE owed to D-02: ₹10,000 + 18% = ₹11,800, bill dated `billDate` (its due date). */
  async function postedExpense(billDate: string, billNo = 'HV/101') {
    asRole('AC');
    const acc = (await api.accounts.list({ q: 'Repairs' }))[0] ?? (await api.accounts.create({ name: 'Repairs & Maintenance', head: 'EXPENSES' }));
    const open = await api.accounts.saveExpense({
      date: '2026-12-20', billNo, billDate, partyId: 'D-02', debitAccountId: acc.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Pump repair', hsnSac: '998719', billQty: 1, rate: 10000, gstRate: 18, rcm: false, input: true }],
    });
    return api.accounts.postExpense(open.id);
  }

  it('TC-MPRV-09 a posted Direct expense with an open balance is a payment-run candidate, due on its bill date', async () => {
    const a = await billFor('D-02', '2026-12-10');
    const de = await postedExpense('2026-12-18');
    await postedExpense('2026-12-22', 'HV/102'); // due after the picked date
    asRole('AC');
    const view = await api.accounts.paymentRunCandidates('2026-12-21');
    const d02 = view.parties.find((p) => p.partyId === 'D-02')!;
    expect(d02.bills.map((x) => [x.type, x.billId])).toEqual([['PB', a.id], ['DE', de.id]]);
    expect(d02.bills[1]).toMatchObject({ no: de.no, billRef: 'HV/101', dueDate: '2026-12-18', total: 11800, outstanding: 11800, held: false, drafted: false });
    expect(d02.payable).toBe(PB_TOTAL + 11800);

    asRole('PH');
    await api.accounts.setPaymentRunThreshold(2000000);
    asRole('AC');
    const run = await api.accounts.createPaymentRun({ dueBy: '2026-12-21', date: '2026-12-23', mode: 'NEFT', billIds: [de.id] });
    expect((await api.accounts.paymentRunCandidates('2026-12-21')).parties[0].bills.find((x) => x.billId === de.id)).toMatchObject({ drafted: true });
    await api.accounts.postPaymentRun(run.id);
    expect(await api.accounts.openItems('D-02')).toEqual(expect.not.arrayContaining([expect.objectContaining({ id: de.id })]));
    const after = await api.accounts.paymentRunCandidates('2026-12-21');
    expect(after.parties.flatMap((p) => p.bills.map((x) => x.billId))).toEqual([a.id]);
  });
});
