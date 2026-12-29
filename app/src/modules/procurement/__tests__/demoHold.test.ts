import { api } from '@/api';
import { loadFixture } from '@/test/helpers';

describe('MP-RV Demo data: a payment hold', () => {
  it('TC-MPRV-12 Demo data shows one pending payment hold, on a PLX bill raised through the bill flow and more than 1% off its GRN', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const holds = (await api.approvals.list({ type: 'PAYMENT_HOLD' })).filter((a) => a.status === 'PENDING');
    expect(holds).toHaveLength(1);
    const { bill } = await api.procurement.bill(holds[0].refId);
    expect(bill.plant).toBe('PLX');
    expect(Math.abs(bill.taxable - bill.grnAmount) / bill.grnAmount).toBeGreaterThan(0.01);
    expect(await api.procurement.paymentHold(bill.id)).toMatchObject({ onHold: true, status: 'PENDING' });
    // Raised by the automation rule on bill.created, so it is logged.
    expect(await api.automations.log({ ruleId: 'bill.paymentHold' })).toEqual([expect.objectContaining({ subjectId: bill.id, status: 'DONE' })]);
    // Posted once, like every bill.
    const rows = (await api.accounts.statement({ accountId: api.accounts.partyAccountId(bill.supplierId) })).rows.filter((r) => r.voucherNo === bill.billNo);
    expect(rows).toHaveLength(1);
    expect(rows[0].credit).toBe(bill.total);
  });
});
