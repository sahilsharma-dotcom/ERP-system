import { api } from '@/api';
import { transact } from '@/store/db';
import { loadFixture, loadFreshStart } from '@/data/fixtures';
import { asRole } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';
import { quietMorningSummary } from '@/modules/tasks/__tests__/quiet';

beforeEach(() => quietMorningSummary());

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Office rent', hsnSac: '997212', unit: 'NOS', nos: 1, billQty: 1, rate: 40000, gstRate: 18, rcm: false, input: true, ...over });

/** A posted Direct expense for December's rent, the template a recurring definition is set up from. */
async function rentVoucher() {
  // ₹47,200 rent is above the default expense approval threshold (ticket 03): raise it so these tests post directly.
  asRole('PH');
  await api.accounts.setExpenseApprovalThreshold(100000);
  asRole('AC');
  const rent = await api.accounts.create({ name: 'Rent', head: 'EXPENSES', hsnSac: '997212', gstRate: 18 });
  const landlord = await api.parties.create({ name: 'Civil Lines Estates', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur',
    gstRegistered: true, gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '4 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const v = await api.accounts.saveExpense({ date: '2026-12-05', billNo: 'R/12', billDate: '2026-12-05', partyId: landlord.id,
    debitAccountId: rent.id, inputType: 'GST_INPUT', lines: [line()], narration: 'Office rent' });
  await api.accounts.postExpense(v.id);
  return { rent, landlord, source: v };
}

describe('MP-18 Recurring vouchers', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP18-01 a recurring definition set up from a Direct expense stores party, accounts, lines, frequency and day', async () => {
    const { rent, landlord, source } = await rentVoucher();
    const def = await api.accounts.createRecurring({ fromVoucherId: source.id, name: 'Office rent', frequency: 'MONTHLY', day: 5 });
    expect(def).toMatchObject({
      name: 'Office rent', frequency: 'MONTHLY', day: 5, status: 'ACTIVE', startMonth: '2027-01',
      partyId: landlord.id, debitAccountId: rent.id, creditAccountId: api.accounts.partyAccountId(landlord.id), inputType: 'GST_INPUT',
      narration: 'Office rent',
    });
    expect(def.lines).toEqual([line()]);
    expect(await api.accounts.recurringVouchers()).toEqual([def]);
  });
});

const at = (date: string) => new Date(`${date}T09:00:00+05:30`);
const drafts = async () => (await api.accounts.vouchers({ type: 'DE', status: 'OPEN' })).sort((a, b) => a.date.localeCompare(b.date));

async function monthlyRent(over: Partial<Parameters<typeof api.accounts.createRecurring>[0]> = {}) {
  const x = await rentVoucher();
  const def = await api.accounts.createRecurring({ fromVoucherId: x.source.id, name: 'Office rent', frequency: 'MONTHLY', day: 5, ...over });
  return { ...x, def };
}

describe('MP-18 Recurring vouchers: the sweep', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP18-02 on the due date the sweep drafts one Open voucher and notifies the Accountant; running again does nothing', async () => {
    await monthlyRent();
    await api.automations.run(at('2027-01-04'));
    expect(await drafts()).toHaveLength(0);

    const first = await api.automations.run(at('2027-01-05'));
    const second = await api.automations.run(at('2027-01-05'));
    await api.automations.run(at('2027-01-20'));
    expect(first.fired).toBe(1);
    expect(second.fired).toBe(0);
    const list = await drafts();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'DE', status: 'OPEN', date: '2027-01-05' });
    expect(list[0].no).toBeUndefined();
    expect(list[0].expense!.totals).toMatchObject({ taxable: 40000, cgst: 3600, sgst: 3600, net: 47200 });

    const alerts = await api.automations.alerts();
    // (The posted template DE is also a payable now, so it raises its own payment-due alert: look at this rule's only.)
    expect(alerts.items.filter((a) => a.ruleId === 'accounts.recurring')).toEqual([expect.objectContaining({ link: `/accounts/expense/${list[0].id}` })]);
    expect(alerts.items.find((a) => a.ruleId === 'accounts.recurring')!.message).toContain('Office rent');
  });

  it('TC-MP18-03 a late sweep catches up every missed period once each', async () => {
    await monthlyRent();
    await api.automations.run(at('2027-03-10'));
    await api.automations.run(at('2027-03-10'));
    await api.automations.run(at('2027-03-11'));
    expect((await drafts()).map((v) => v.date)).toEqual(['2027-01-05', '2027-02-05', '2027-03-05']);
  });

  it('TC-MP18-04 quarterly definitions draft every third month; a day past the month end uses its last day', async () => {
    await monthlyRent({ frequency: 'QUARTERLY', day: 31, startMonth: '2027-01' });
    await api.automations.run(at('2027-07-31'));
    expect((await drafts()).map((v) => v.date)).toEqual(['2027-01-31', '2027-04-30', '2027-07-31']);
  });
});

describe('MP-18 Recurring vouchers: drafts, pause and end', () => {
  beforeEach(() => asRole('AC'));

  it('TC-MP18-05 the draft shows its recurring definition and leaves the Bill No for the Accountant, who enters it and posts', async () => {
    const { def, landlord, rent } = await monthlyRent();
    await api.automations.run(at('2027-01-05'));
    const [draft] = await drafts();
    expect(draft.expense).toMatchObject({ billNo: '', billDate: '2027-01-05', billFrom: { partyId: landlord.id }, debitAccountId: rent.id });
    expect(await api.accounts.recurringFor(draft.id)).toMatchObject({ definition: { id: def.id, name: 'Office rent' }, period: '2027-01' });
    await expect(api.accounts.postExpense(draft.id)).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'billNo' } });

    const x = draft.expense!;
    await api.accounts.saveExpense({ id: draft.id, date: draft.date, billNo: 'R/01', billDate: x.billDate, partyId: x.billFrom.partyId,
      debitAccountId: x.debitAccountId, creditAccountId: x.creditAccountId, inputType: x.inputType, lines: x.lines, narration: draft.narration });
    const posted = await api.accounts.postExpense(draft.id);
    expect(posted).toMatchObject({ status: 'POSTED', no: 'PLX/DE/26-27/0002' });
    expect(await api.accounts.recurringFor(draft.id)).toMatchObject({ period: '2027-01' });
    expect((await api.accounts.statement({ accountId: rent.id })).closing).toBe(80000);
  });

  it('TC-MP18-06 a paused definition drafts nothing; on resume the paused periods are skipped; an ended one stops for good', async () => {
    const { def } = await monthlyRent();
    await api.accounts.pauseRecurring(def.id);
    await api.automations.run(at('2027-02-10'));
    expect(await drafts()).toHaveLength(0);

    vi.setSystemTime(at('2027-02-10'));
    expect(await api.accounts.resumeRecurring(def.id)).toMatchObject({ status: 'ACTIVE' });
    await api.automations.run(at('2027-03-05'));
    expect((await drafts()).map((v) => v.date)).toEqual(['2027-03-05']);

    expect(await api.accounts.endRecurring(def.id)).toMatchObject({ status: 'ENDED' });
    await api.automations.run(at('2027-06-05'));
    expect(await drafts()).toHaveLength(1);
    await expect(api.accounts.resumeRecurring(def.id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });

  it('TC-MP18-07 recurring definitions survive Fresh start, and periods already drafted are not drafted again', async () => {
    loadFixture('demo');
    asRole('AC');
    const names = async () => (await api.accounts.recurringVouchers()).map((r) => r.name);
    expect(await names()).toEqual(['Electricity', 'Office rent', 'Security contract']);
    await api.automations.run(at('2027-01-01'));
    expect((await drafts()).map((v) => v.date)).toEqual(['2027-01-01']);

    loadFreshStart();
    asRole('AC');
    expect(await names()).toEqual(['Electricity', 'Office rent', 'Security contract']);
    expect(await drafts()).toHaveLength(0);
    await api.automations.run(at('2027-01-01'));
    expect(await drafts()).toHaveLength(0);
    await api.automations.run(at('2027-02-01'));
    expect((await drafts()).map((v) => v.date)).toEqual(['2027-01-07', '2027-01-10', '2027-02-01']);
  });

  it('TC-MP18-08 cost allocation on the source voucher is copied onto each draft', async () => {
    const { source } = await rentVoucher();
    const allocation = [{ costCentreId: 'cc_1', amount: 30000 }, { costCentreId: 'cc_2', amount: 10000 }];
    transact((db) => { (db.vouchers[source.id] as unknown as Record<string, unknown>).allocation = allocation; });
    await api.accounts.createRecurring({ fromVoucherId: source.id, name: 'Office rent', frequency: 'MONTHLY', day: 5 });
    await api.automations.run(at('2027-01-05'));
    expect((await drafts())[0]).toMatchObject({ allocation });
  });

  it('TC-MP18-09 a draft that cannot be made (account deactivated) is logged as failed and leaves nothing half-written', async () => {
    const { rent } = await monthlyRent();
    await api.accounts.deactivate(rent.id);
    expect(await api.automations.run(at('2027-01-05'))).toMatchObject({ failed: 1 });
    expect(await drafts()).toHaveLength(0);
    expect(await api.automations.log({ ruleId: 'accounts.recurring', status: 'FAILED' })).toEqual([expect.objectContaining({ error: expect.stringContaining('inactive') })]);
  });

  it('TC-MP18-10 only a Direct expense can be made recurring, with a day between 1 and 31', async () => {
    const { source } = await rentVoucher();
    await expect(api.accounts.createRecurring({ fromVoucherId: source.id, name: 'Rent', frequency: 'MONTHLY', day: 0 }))
      .rejects.toMatchObject({ details: { field: 'day' } });
    await expect(api.accounts.createRecurring({ fromVoucherId: source.id, name: ' ', frequency: 'MONTHLY', day: 5 }))
      .rejects.toMatchObject({ details: { field: 'name' } });
    asRole('PO');
    await expect(api.accounts.createRecurring({ fromVoucherId: source.id, name: 'Rent', frequency: 'MONTHLY', day: 5 }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
