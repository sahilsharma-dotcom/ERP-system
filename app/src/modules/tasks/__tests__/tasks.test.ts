import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';
import { registerDemoApprovalType } from '@/modules/approvals/demoType';
import { __unregisterApprovalType } from '@/modules/approvals/approval.registry';
import { registerHoldType, __unregisterHoldType } from '../task.registry';
import type { ExpenseLineInput } from '@/modules/accounts/types';

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', billQty: 1, rate: 3000, gstRate: 12, rcm: false, input: true, ...over });

/** A Direct expense draft for a hotel bill: 1 × ₹3,000 + 12% = ₹3,360 net (under the ₹25,000 approval threshold). */
let hotelAccounts: { hotelId: string; partyId: string } | undefined;
beforeEach(() => { hotelAccounts = undefined; });
async function hotelExpense(over: Record<string, unknown> = {}) {
  asRole('AC');
  if (!hotelAccounts) {
    const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
    const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
    hotelAccounts = { hotelId: hotel.id, partyId: party.id };
  }
  return api.accounts.saveExpense({
    date: '2026-12-23', billNo: 'HV/101', billDate: '2026-12-22', partyId: hotelAccounts.partyId, debitAccountId: hotelAccounts.hotelId,
    inputType: 'GST_INPUT', lines: [line()], ...over,
  });
}

/** A Purchase bill dated 2026-12-23; the plant's 1 payment day makes it due 2026-12-24. */
async function scrapBill(vehicle = 'UK06AB1234') {
  dealersOnly();
  asRole('PH');
  const { id } = await toApproved({ dealerId: 'D-01', vehicle });
  return api.procurement.createBill(id);
}

const groupOf = async (id: string) => (await api.tasks.next()).find((g) => g.id === id);

describe('MP-21 My Next Tasks', () => {
  it('TC-MP21-01 an Open voucher is a task for the Accountant, linking to its edit screen; posting it clears the task', async () => {
    const v = await hotelExpense();
    const g = await groupOf('vouchers');
    expect(g?.items).toEqual([expect.objectContaining({ id: v.id, link: `/accounts/expense/${v.id}` })]);
    await api.accounts.postExpense(v.id);
    expect(await groupOf('vouchers')).toBeUndefined();
  });

  it('TC-MP21-02 an approval the Accountant raised is listed as waiting, linking to the inbox item; it clears once decided', async () => {
    const v = await hotelExpense({ lines: [line({ billQty: 10 })] }); // ₹33,600: above the threshold
    await api.accounts.postExpense(v.id);
    const g = await groupOf('approvals');
    expect(g?.items).toHaveLength(1);
    const item = g!.items[0];
    expect(item.link).toMatch(/^\/approvals\?id=/);
    asRole('PH');
    await api.approvals.approve(item.id);
    asRole('AC');
    expect(await groupOf('approvals')).toBeUndefined();
  });

  it('TC-MP21-03 unpaid bills due within 3 days or overdue are tasks for the Accountant, linking to the bill', async () => {
    const bill = await scrapBill();
    asRole('AC');
    const g = await groupOf('payments');
    expect(g?.items).toEqual([expect.objectContaining({ id: bill.id, link: `/procurement/bills/${bill.id}` })]);
    expect(g!.items[0].detail).toContain('Due tomorrow');
    asRole('PH');
    await api.procurement.recordPayment(bill.id, { amount: bill.total, mode: 'CASH' });
    asRole('AC');
    expect(await groupOf('payments')).toBeUndefined();
  });

  it('TC-MP21-04 an open weigh slip missing its second weight is a task for the Weighbridge Operator', async () => {
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB9999', purpose: 'SCRAP_INWARD', firstWeight: 18000 });
    const g = await groupOf('weighSlips');
    expect(g?.items).toEqual([expect.objectContaining({ id: s.id, link: `/weighbridge?date=${s.date}` })]);
    expect(g!.items[0].title).toContain(s.slipNo);
    await api.weighbridge.recordSecond(s.id, 6200);
    expect(await groupOf('weighSlips')).toBeUndefined();
  });

  it('TC-MP21-05 tasks are per role: the Weighbridge Operator does not see vouchers or dues, the Accountant not weigh slips', async () => {
    await hotelExpense();
    await scrapBill();
    asRole('WB');
    await api.weighbridge.start({ vehicleNo: 'UK06AB9999', purpose: 'SCRAP_INWARD', firstWeight: 18000 });
    expect((await api.tasks.next()).map((g) => g.id)).toEqual(['weighSlips']);
    asRole('AC');
    expect((await api.tasks.next()).map((g) => g.id)).toEqual(['vouchers', 'payments']);
  });

  it('TC-MP21-06 a pending hold is a task to resolve for the roles its hold type names, not an approval waiting', async () => {
    registerDemoApprovalType({ type: 'DEMO_HOLD', title: 'Demo hold' });
    registerHoldType({ approvalType: 'DEMO_HOLD', roles: ['AC'], link: (a) => `/procurement/bills/${a.refId}` });
    try {
      asRole('PO');
      const hold = await api.approvals.create({ type: 'DEMO_HOLD', refType: 'BILL', refId: 'b1', refNo: 'PB-1', raisedBy: 'PO', keyValue: 1000, keyValueKind: 'INR' });
      asRole('AC');
      expect((await groupOf('holds'))?.items).toEqual([expect.objectContaining({ id: hold.id, link: '/procurement/bills/b1' })]);
      asRole('PO');
      expect(await groupOf('approvals')).toBeUndefined();
      expect(await groupOf('holds')).toBeUndefined();
    } finally {
      __unregisterHoldType('DEMO_HOLD');
      __unregisterApprovalType('DEMO_HOLD');
    }
  });
});

const at = (iso: string) => new Date(`${iso}+05:30`);
const paymentAlerts = async () => (await api.automations.log()).filter((e) => e.ruleId === 'tasks.paymentDue');

describe('MP-21 Payment due alerts', () => {
  it('TC-MP21-07 a bill due within 3 days alerts the Accountant in the bell once, linking to the bill', async () => {
    const bill = await scrapBill(); // due 2026-12-24
    await api.automations.run(at('2026-12-23T10:00:00'));
    await api.automations.run(at('2026-12-23T11:00:00'));
    await api.automations.run(at('2026-12-24T09:00:00'));
    expect(await paymentAlerts()).toHaveLength(1);
    asRole('AC');
    const alerts = await api.automations.alerts();
    expect(alerts.items).toEqual([expect.objectContaining({ ruleId: 'tasks.paymentDue', subjectId: bill.id, link: `/procurement/bills/${bill.id}` })]);
  });

  it('TC-MP21-08 once overdue the bill alerts again, once; a paid bill never alerts', async () => {
    const bill = await scrapBill();
    await api.automations.run(at('2026-12-23T10:00:00'));
    await api.automations.run(at('2026-12-25T10:00:00'));
    await api.automations.run(at('2026-12-26T10:00:00'));
    expect((await paymentAlerts()).map((e) => e.key)).toEqual([`paymentDue:${bill.id}:overdue`, `paymentDue:${bill.id}:soon`]);

    const paid = await scrapBill('UK06AB5678');
    await api.procurement.recordPayment(paid.id, { amount: paid.total, mode: 'CASH' });
    await api.automations.run(at('2026-12-27T10:00:00'));
    expect((await paymentAlerts()).some((e) => e.subjectId === paid.id)).toBe(false);
  });

  it('TC-MP21-09 a bill due further out than the alert window does not alert yet', async () => {
    asRole('PH');
    await api.automations.updateRule('tasks.paymentDue', { settings: { daysAhead: 0 } });
    await scrapBill(); // due tomorrow
    await api.automations.run(at('2026-12-23T10:00:00'));
    expect(await paymentAlerts()).toHaveLength(0);
    asRole('AC');
    expect(await groupOf('payments')).toBeUndefined();
  });
});

describe('MP-21 Morning summary', () => {
  /** Yesterday (from the 24th) = 2026-12-23: three trucks weighed (the scrap truck's slip is automatic), one still open; one posted expense; one approval waiting. */
  async function yesterdaysWork() {
    const bill = await scrapBill(); // due 2026-12-24, raises no approval once approved
    asRole('WB');
    const a = await api.weighbridge.start({ vehicleNo: 'UK06AB1111', purpose: 'SCRAP_INWARD', firstWeight: 18450 });
    await api.weighbridge.recordSecond(a.id, 6200);
    const b = await api.weighbridge.start({ vehicleNo: 'UK06AB2222', purpose: 'OTHER', firstWeight: 9000 });
    await api.weighbridge.recordSecond(b.id, 7000);
    await api.weighbridge.start({ vehicleNo: 'UK06AB3333', purpose: 'SCRAP_INWARD', firstWeight: 12000 });
    const v = await hotelExpense();
    await api.accounts.postExpense(v.id);
    const big = await hotelExpense({ billNo: 'HV/102', lines: [line({ billQty: 10 })] });
    await api.accounts.postExpense(big.id); // pending approval, not booked
    return { bill };
  }

  it('TC-MP21-10 at 8:00 the sweep writes the morning summary to the Plant Head\'s outbox from a fixed template, once a day', async () => {
    await yesterdaysWork();
    asRole('PH');
    await api.automations.run(at('2026-12-24T07:59:00'));
    expect((await api.automations.outbox()).filter((m) => m.ruleId === 'tasks.morningSummary')).toEqual([]);
    expect(await api.tasks.morningSummary()).toBeNull();

    await api.automations.run(at('2026-12-24T08:00:00'));
    await api.automations.run(at('2026-12-24T12:00:00'));
    const out = (await api.automations.outbox()).filter((m) => m.ruleId === 'tasks.morningSummary');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ to: 'PH', title: 'Morning summary' });
    expect(out[0].body).toBe([
      'Good morning. Summary for PLX, 2026-12-24:',
      'Trucks on 23-Dec-2026: 3 trucks weighed, 26.50 MT net',
      'Expenses booked: 1 expense voucher booked, ₹3,360.00',
      'Payments due today: 1 bill, ₹3,34,875.00; 1 bill overdue, ₹3,360.00', // the posted expense, due on its bill date (22-Dec)
      'Approvals: 1 approval waiting',
    ].join('\n'));

    await api.automations.run(at('2026-12-25T08:30:00'));
    expect((await api.automations.outbox()).filter((m) => m.ruleId === 'tasks.morningSummary')).toHaveLength(2);
  });

  it('TC-MP21-11 each part of the summary links to its source screen', async () => {
    await yesterdaysWork();
    asRole('PH');
    await api.automations.run(at('2026-12-24T08:05:00'));
    const s = (await api.tasks.morningSummary())!;
    expect(s).toMatchObject({ date: '2026-12-24', trucks: 3, netKg: 26500, expenseCount: 1, dueTodayCount: 1, approvalsWaiting: 1 });
    expect(s.parts.map((p) => [p.id, p.link])).toEqual([
      ['trucks', '/weighbridge?date=2026-12-23'],
      ['expenses', '/accounts/day-book?date=2026-12-23'],
      ['payments', '/procurement/receipts'],
      ['approvals', '/approvals'],
    ]);
  });

  it('TC-MP21-12 the summary is per plant: the other plant gets its own, with no scrap dues', async () => {
    asRole('PH', 'PLM');
    await api.automations.run(at('2026-12-24T08:05:00'));
    const s = (await api.tasks.morningSummary())!;
    expect(s).toMatchObject({ plant: 'PLM', trucks: 0, dueTodayCount: 0 });
    asRole('PH', 'PLX');
    expect(await api.tasks.morningSummary()).toBeNull();
  });
});

describe('MP-21 Holds from other modules', () => {
  it('TC-MP21-17 a Dispatch on weight hold is a hold to resolve for the Weighbridge Operator, linking to the Dispatch', async () => {
    loadFixture('sales', { plant: 'PLX', role: 'SD' });
    const so = await confirmedSO(4000);
    const d = await dispatchFifo(so.id, 4000);
    await api.sales.createInvoice(d.id);
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
    await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
    await api.weighbridge.recordSecond(s.id, 3000); // 4,100 kg against 4,000 invoiced: beyond 0.5%
    expect((await groupOf('holds'))?.items).toEqual([expect.objectContaining({ title: expect.stringContaining('Weight hold'), link: `/sales/dispatches/${d.id}` })]);
  });
});

describe('MP-RV Payment holds vs dues', () => {
  /** A registered dealer's bill billed ₹3,40,000 against a ₹3,34,875 GRN (+1.53%): on payment hold. Due 2026-12-24. */
  async function heldBill(vehicle = 'UK06AB7001') {
    dealersOnly();
    asRole('PH');
    const { id } = await toApproved({ dealerId: 'D-02', vehicle });
    return api.procurement.createBill(id, { supplierInvoiceNo: `SP/${vehicle}`, supplierInvoiceDate: '2026-12-23', amount: 340000 });
  }
  const holdOf = async (billId: string) => {
    asRole('PH');
    return (await api.approvals.list({ type: 'PAYMENT_HOLD' })).find((a) => a.refId === billId)!;
  };

  it('TC-MPRV-01 a bill on payment hold is not a payment due: no task, no alert, not in the morning summary', async () => {
    const b = await heldBill();
    expect((await api.procurement.paymentHold(b.id)).onHold).toBe(true);
    asRole('AC');
    expect(await groupOf('payments')).toBeUndefined();
    await api.automations.run(at('2026-12-24T09:00:00'));
    await api.automations.run(at('2026-12-26T09:00:00'));
    expect(await paymentAlerts()).toEqual([]);
    asRole('PH');
    const s = (await api.tasks.morningSummary())!;
    expect(s).toMatchObject({ dueTodayCount: 0, dueTodayAmount: 0, overdueCount: 0, overdueAmount: 0 });
  });

  it('TC-MPRV-02 once the hold is approved the bill is due again', async () => {
    const b = await heldBill();
    await api.approvals.approve((await holdOf(b.id)).id);
    asRole('AC');
    expect((await groupOf('payments'))?.items).toEqual([expect.objectContaining({ id: b.id })]);
  });

  it('TC-MPRV-03 a bill whose hold was rejected is a "Blocked by payment hold" task for the Accountant, linking to the bill', async () => {
    const b = await heldBill();
    await api.approvals.reject((await holdOf(b.id)).id, 'Bill rate is above the PO');
    asRole('AC');
    expect(await groupOf('payments')).toBeUndefined();
    const items = (await groupOf('holds'))?.items ?? [];
    expect(items).toEqual([expect.objectContaining({ id: b.id, link: `/procurement/bills/${b.id}`, tone: 'bad' })]);
    expect(items[0].title).toContain('Blocked by payment hold');
    expect(items[0].title).toContain(b.billNo);
    expect(items[0].detail).toContain('Bill rate is above the PO');
    asRole('WB');
    expect(await groupOf('holds')).toBeUndefined();
  });
});

describe('MP-RV Direct expense vouchers as payables', () => {
  it('TC-MPRV-10 a posted Direct expense still owed is a payment due (on its bill date): task, alert and morning summary', async () => {
    const v = await hotelExpense({ billDate: '2026-12-24' }); // ₹3,360 owed to the hotel, due 24-Dec
    await api.accounts.postExpense(v.id);
    const g = await groupOf('payments');
    expect(g?.items).toEqual([expect.objectContaining({ id: v.id, link: `/accounts/expense/${v.id}`, tone: 'warn' })]);
    expect(g!.items[0].detail).toContain('Due tomorrow');
    expect(g!.items[0].detail).toContain('₹3,360.00');

    await api.automations.run(at('2026-12-24T09:00:00'));
    expect(await paymentAlerts()).toEqual([expect.objectContaining({ key: `paymentDue:${v.id}:soon`, subjectId: v.id })]);
    asRole('PH');
    expect(await api.tasks.morningSummary()).toMatchObject({ dueTodayCount: 1, dueTodayAmount: 3360 });

    // Paid in full: no longer due.
    asRole('AC');
    await api.accounts.createPayment({ partyId: hotelAccounts!.partyId, date: '2026-12-24', mode: 'CASH', amount: 3360, adjustments: [{ type: 'DE', id: v.id, amount: 3360 }] });
    expect(await groupOf('payments')).toBeUndefined();
  });
});
