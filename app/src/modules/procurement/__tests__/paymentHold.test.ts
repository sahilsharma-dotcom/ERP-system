import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { dealersOnly, toApproved } from './flow';

// Standard flow: GRN value ₹3,34,875 (Clear 7,675 kg @33, Green 2,400 @24, Mixed 1,500 @16).
const GRN = 334875;

beforeEach(() => dealersOnly());

async function bill(amount?: number, vehicle = 'UK06AB1001', invNo = 'SP/1') {
  asRole('PH');
  const { id } = await toApproved({ dealerId: 'D-02', vehicle });
  return api.procurement.createBill(id, { supplierInvoiceNo: invNo, supplierInvoiceDate: '2026-12-23', amount });
}

const holdsOf = async (billId: string) => {
  asRole('PH');
  return (await api.approvals.list({ type: 'PAYMENT_HOLD' })).filter((a) => a.refId === billId);
};

describe('MP-17 Payment hold', () => {
  it('TC-MP17-01 a bill more than 1% off its GRN value goes on payment hold, raised by the event rule and logged', async () => {
    const b = await bill(340000); // +5,125 = +1.53%
    const holds = await holdsOf(b.id);
    expect(holds).toHaveLength(1);
    expect(holds[0]).toMatchObject({ status: 'PENDING', refType: 'BILL', keyValue: 5125, keyValueKind: 'INR' });
    expect(holds[0].payload).toMatchObject({
      billId: b.id, billNo: b.billNo, grnAmount: GRN, billedTaxable: 340000, diff: 5125, diffPct: 1.53, tolerancePct: 1,
      lines: expect.arrayContaining([expect.objectContaining({ gradeId: 'CLEAR', poRate: 33, grnQty: 7675, grnValue: 253275 })]),
    });
    expect(await api.procurement.paymentHold(b.id)).toMatchObject({ onHold: true, status: 'PENDING', approvalId: holds[0].id });

    const log = await api.automations.log({ ruleId: 'bill.paymentHold' });
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: 'DONE', subjectId: b.id, subjectNo: b.billNo });
    expect(log[0].message).toContain('1.53%');
  });

  it('TC-MP17-02 within tolerance (and a self-invoice at the GRN value) raises no hold', async () => {
    const b = await bill(336000); // +0.34%
    expect(await holdsOf(b.id)).toEqual([]);
    expect(await api.procurement.paymentHold(b.id)).toMatchObject({ onHold: false });
    asRole('PH');
    const { id } = await toApproved({ dealerId: 'D-01', vehicle: 'UK06AB1002' });
    const siv = await api.procurement.createBill(id);
    expect(await holdsOf(siv.id)).toEqual([]);
    expect(await api.automations.log({ ruleId: 'bill.paymentHold' })).toEqual([]);
  });

  it('TC-MP17-03 a lower bill beyond tolerance is held too; the tolerance is a rule setting; switched off, nothing is held', async () => {
    expect(await holdsOf((await bill(330000, 'UK06AB1001', 'SP/1')).id)).toHaveLength(1); // -1.46%
    asRole('PH');
    await api.automations.updateRule('bill.paymentHold', { settings: { pct: 2 } });
    expect(await holdsOf((await bill(340000, 'UK06AB1002', 'SP/2')).id)).toEqual([]);
    asRole('PH');
    await api.automations.updateRule('bill.paymentHold', { settings: { pct: 1 }, enabled: false });
    expect(await holdsOf((await bill(350000, 'UK06AB1003', 'SP/3')).id)).toEqual([]);
  });

  it('TC-MP17-04 a held bill refuses payment through the bill payment and the Payment voucher; approving releases it', async () => {
    const b = await bill(340000);
    asRole('PO');
    await expect(api.procurement.recordPayment(b.id, { amount: 1000, mode: 'CASH' })).rejects.toMatchObject({ code: 'PAYMENT_HOLD' });
    asRole('AC');
    await expect(api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 1000, adjustments: [{ type: 'PB', id: b.id, amount: 1000 }],
    })).rejects.toMatchObject({ code: 'PAYMENT_HOLD' });
    expect(await api.accounts.vouchers({ type: 'PV' })).toEqual([]);
    expect((await api.procurement.bill(b.id)).bill.payments).toEqual([]);

    const [hold] = await holdsOf(b.id);
    await api.approvals.approve(hold.id);
    expect(await api.procurement.paymentHold(b.id)).toMatchObject({ onHold: false, status: 'APPROVED' });
    asRole('AC');
    const v = await api.accounts.createPayment({
      partyId: 'D-02', date: '2026-12-23', mode: 'CASH', amount: 1000, adjustments: [{ type: 'PB', id: b.id, amount: 1000 }],
    });
    expect(v.status).toBe('POSTED');
    expect((await api.procurement.bill(b.id)).bill.paymentStatus).toBe('PART_PAID');
  });

  it('TC-MP17-05 a rejected difference keeps the bill unpayable', async () => {
    const b = await bill(340000);
    const [hold] = await holdsOf(b.id);
    await api.approvals.reject(hold.id, 'Bill rate is above the PO');
    expect(await api.procurement.paymentHold(b.id)).toMatchObject({ onHold: true, status: 'REJECTED', reason: 'Bill rate is above the PO' });
    asRole('PO');
    await expect(api.procurement.recordPayment(b.id, { amount: 1000, mode: 'CASH' })).rejects.toMatchObject({ code: 'PAYMENT_HOLD' });
  });

  it('TC-MP17-15 a payment hold is a task for the Accountant, linking to the bill; approving clears it', async () => {
    const b = await bill(340000);
    asRole('AC');
    const holds = async () => (await api.tasks.next()).find((g) => g.id === 'holds')?.items ?? [];
    expect(await holds()).toEqual([expect.objectContaining({ title: expect.stringContaining('Payment hold'), link: `/procurement/bills/${b.id}` })]);
    const [hold] = await holdsOf(b.id);
    await api.approvals.approve(hold.id);
    asRole('AC');
    expect(await holds()).toEqual([]);
  });
});

describe('MP-RV Payment hold at every plant', () => {
  it('TC-MPRV-11 the payment-hold rule is listed for every plant, not just the scrap plant', async () => {
    for (const plant of ['PLX', 'PLM'] as const) {
      asRole('PH', plant);
      expect((await api.automations.rules()).map((r) => r.id)).toContain('bill.paymentHold');
    }
  });
});
