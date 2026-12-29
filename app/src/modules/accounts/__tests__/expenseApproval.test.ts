import { api } from '@/api';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', billQty: 10, rate: 3000, gstRate: 12, rcm: false, input: true, ...over });

const closing = async (accountId: string) => (await api.accounts.statement({ accountId })).closing;

/** A hotel bill: 10 × ₹3,000 + 12% GST = ₹33,600 net, above the default ₹25,000 threshold. */
async function setup() {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], expsOfEmp: 'R. Sharma', aprovByEmp: 'K. Verma', ...over,
  });
  const partyAcc = api.accounts.partyAccountId(party.id);
  const submit = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await api.accounts.saveExpense(draft(over))).id);
  return { hotel, party, partyAcc, draft, submit };
}

describe('MP-03 Expense voucher approval', () => {
  it('TC-MP03-01 an expense above the threshold goes to Pending approval with no postings and raises an Expense voucher approval', async () => {
    const { hotel, partyAcc, submit } = await setup();
    const v = await submit();
    expect(v).toMatchObject({ status: 'PENDING_APPROVAL' });
    expect(v.no).toBeUndefined();
    expect(await closing(hotel.id)).toBe(0);
    expect(await closing(partyAcc)).toBe(0);

    asRole('PH');
    const [item] = await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' });
    expect(item).toMatchObject({ title: 'Expense voucher', refId: v.id, keyValue: 33600, keyValueKind: 'INR', raisedBy: 'AC' });
  });

  it('TC-MP03-02 an expense at or below the threshold posts straight away', async () => {
    const { hotel, submit } = await setup();
    const v = await submit({ lines: [line({ billQty: 1, rate: 25000, gstRate: 0 })] }); // exactly ₹25,000 net
    expect(v).toMatchObject({ status: 'POSTED', no: 'PLX/DE/26-27/0001' });
    expect(await closing(hotel.id)).toBe(25000);
    asRole('PH');
    expect(await api.approvals.list({ type: 'EXPENSE_VOUCHER' })).toHaveLength(0);
  });

  it('TC-MP03-03 approving posts the voucher in the same step', async () => {
    const { hotel, partyAcc, submit } = await setup();
    const v = await submit();
    asRole('PH');
    const ap = (await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' }))[0];
    await api.approvals.approve(ap.id);
    expect(await api.accounts.voucher(v.id)).toMatchObject({ status: 'POSTED', no: 'PLX/DE/26-27/0001' });
    expect(await closing(hotel.id)).toBe(30000);
    expect(await closing(partyAcc)).toBe(-33600);
    expect((await api.accounts.expenseApproval(v.id))?.status).toBe('APPROVED');
    expect(await api.accounts.pendingExpenses()).toEqual([]);
  });

  it('TC-MP03-04 if posting throws, the approval is rolled back too', async () => {
    const { hotel, partyAcc, submit } = await setup();
    const v = await submit();
    asRole('PH');
    const ap = (await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' }))[0];
    await api.accounts.deactivate(hotel.id); // posting re-validates the Debit A/c and refuses
    await expect(api.approvals.approve(ap.id)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await api.approvals.get(ap.id)).status).toBe('PENDING');
    expect(await api.accounts.voucher(v.id)).toMatchObject({ status: 'PENDING_APPROVAL' });
    expect((await api.accounts.voucher(v.id)).no).toBeUndefined();
    expect(await closing(hotel.id)).toBe(0);
    expect(await closing(partyAcc)).toBe(0);
  });

  it('TC-MP03-05 rejecting returns the voucher to Open with the reason and no postings; it can be resubmitted', async () => {
    const { hotel, draft, submit } = await setup();
    const v = await submit();
    asRole('PH');
    const ap = (await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' }))[0];
    await api.approvals.reject(ap.id, 'Two nights only');
    asRole('AC');
    expect(await api.accounts.voucher(v.id)).toMatchObject({ status: 'OPEN' });
    expect(await api.accounts.expenseApproval(v.id)).toMatchObject({ status: 'REJECTED', reason: 'Two nights only' });
    expect(await closing(hotel.id)).toBe(0);

    await api.accounts.saveExpense({ ...draft({ lines: [line({ billQty: 2 })] }), id: v.id });
    const again = await api.accounts.postExpense(v.id);
    expect(again).toMatchObject({ status: 'POSTED' }); // 2 × 3,000 + GST = 6,720: under the threshold
    expect(await closing(hotel.id)).toBe(6000);
  });

  it('TC-MP03-06 Modify changes the amount before posting and the statement shows the modified amount', async () => {
    const { hotel, partyAcc, submit } = await setup();
    const v = await submit();
    asRole('PH');
    const ap = (await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' }))[0];
    expect(ap.originalValues).toEqual({ 'Line 1 rate': 3000 });
    await api.approvals.approve(ap.id, { finalValues: { 'Line 1 rate': 2500 } });
    const posted = await api.accounts.voucher(v.id);
    expect(posted).toMatchObject({ status: 'POSTED' });
    expect(posted.expense!.totals.net).toBe(28000);
    expect(await closing(hotel.id)).toBe(25000);
    const row = (await api.accounts.statement({ accountId: partyAcc })).rows[0];
    expect(row).toMatchObject({ voucherNo: 'PLX/DE/26-27/0001', credit: 28000 });
  });

  it('TC-MP03-07 Exps of Emp and Aprov by Emp are recorded on the voucher and in the inbox item', async () => {
    const { submit } = await setup();
    const v = await submit();
    expect(v.expense).toMatchObject({ expsOfEmp: 'R. Sharma', aprovByEmp: 'K. Verma' });
    asRole('PH');
    const ap = (await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' }))[0];
    expect(ap.payload).toMatchObject({ expsOfEmp: 'R. Sharma', aprovByEmp: 'K. Verma', billNo: 'HV/101', billFrom: 'Hill View Hotel' });
    await api.approvals.approve(ap.id);
    expect((await api.accounts.voucher(v.id)).expense).toMatchObject({ expsOfEmp: 'R. Sharma', aprovByEmp: 'K. Verma' });
  });

  it("TC-MP03-08 List of Pending Approval lists this plant's pending expense vouchers only", async () => {
    const { submit } = await setup();
    const a = await submit();
    await submit({ billNo: 'HV/102', expsOfEmp: '' });
    await submit({ billNo: 'HV/103', lines: [line({ billQty: 1 })] }); // under the threshold: posts
    const rows = await api.accounts.pendingExpenses();
    expect(rows.map((r) => r.billNo)).toEqual(['HV/101', 'HV/102']);
    expect(rows[0]).toMatchObject({ voucherId: a.id, billFrom: 'Hill View Hotel', net: 33600, expsOfEmp: 'R. Sharma' });
    expect(rows[0].approvalId).toBeTruthy();
    asRole('AC', 'PLM');
    expect(await api.accounts.pendingExpenses()).toEqual([]);
  });

  it('TC-MP03-09 the threshold is a plant setting the Plant Head can change', async () => {
    const { submit } = await setup();
    expect(await api.accounts.expenseApprovalThreshold()).toBe(25000);
    await expect(api.accounts.setExpenseApprovalThreshold(50000)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('PH');
    await expect(api.accounts.setExpenseApprovalThreshold(-1)).rejects.toMatchObject({ code: 'VALIDATION' });
    await api.accounts.setExpenseApprovalThreshold(50000);
    expect((await api.masters.settings()).expenseApprovalThreshold).toBe(50000);
    asRole('AC');
    expect(await submit()).toMatchObject({ status: 'POSTED' });
  });

  it('TC-MP03-10 a pending voucher cannot be edited or posted again', async () => {
    const { draft, submit } = await setup();
    const v = await submit();
    await expect(api.accounts.saveExpense({ ...draft(), id: v.id })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    await expect(api.accounts.postExpense(v.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    asRole('PH');
    expect(await api.approvals.list({ status: 'PENDING', type: 'EXPENSE_VOUCHER' })).toHaveLength(1);
  });
});
