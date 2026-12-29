/**
 * Ticket 23: the happy-path journey through the api, then the books invariant over the whole Demo data.
 * Mirrors e2e/JMP_parity_happy_path.spec.ts (which drives the same story through the screens).
 */
import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { today } from '@/lib/time';
import type { PlantCode } from '@/types';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';
import { quietMorningSummary } from '@/modules/tasks/__tests__/quiet';

const PLANTS: PlantCode[] = ['PLX', 'PLM'];
const HOTEL_VENDOR = 'PLX-SVC-11'; // Rudrapur Residency in the accounts demo
const paise = (n: number) => Math.round(n * 100);

/** Debits and credits summed over every account statement of the active plant, optionally for a period. */
async function books(period: { from?: string; to?: string } = {}) {
  let dr = 0;
  let cr = 0;
  for (const a of await api.accounts.list({ includeInactive: true })) {
    const s = await api.accounts.statement({ accountId: a.id, ...period });
    dr += paise(s.totalDebit);
    cr += paise(s.totalCredit);
  }
  return { dr, cr };
}

/** Book a ₹33,600 hotel bill as the Accountant: above the ₹25,000 threshold, so it waits for the Plant Head. */
async function bookHotelExpense() {
  asRole('AC', 'PLX');
  const hotel = (await api.accounts.list({ q: 'Hotel & Lodging' }))[0];
  const saved = await api.accounts.saveExpense({
    date: today(), billNo: 'RR/2701', billDate: today(), partyId: HOTEL_VENDOR, debitAccountId: hotel.id, inputType: 'GST_INPUT',
    lines: [{ item: 'Room charges (customer visit)', billQty: 10, rate: 3000, gstRate: 12, rcm: false, input: true }], expsOfEmp: 'Sales team',
  });
  return { hotel, v: await api.accounts.postExpense(saved.id) };
}

/** Dispatch 5,000 kg to C-02, invoice it, weigh the truck 100 kg short (−2 % against ±0.5 %). */
async function shortDispatch() {
  const so = await confirmedSO(5000, 'C-02');
  const d = await dispatchFifo(so.id, 5000, { vehicleNo: 'UP25AB4321' });
  await api.sales.createInvoice(d.id);
  asRole('WB', 'PLX');
  const s = await api.weighbridge.start({ vehicleNo: 'UP25AB4321', purpose: 'SALES_DISPATCH', firstWeight: 7200 });
  await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
  await api.weighbridge.recordSecond(s.id, 12100);
  return d;
}

/** The whole journey; returns what later assertions need. */
async function journey() {
  const { hotel, v } = await bookHotelExpense();
  asRole('PH', 'PLX');
  const [expenseApproval] = (await api.approvals.list({ type: 'EXPENSE_VOUCHER', status: 'PENDING' })).filter((a) => a.refId === v.id);
  await api.approvals.approve(expenseApproval.id);
  const d = await shortDispatch();
  asRole('PH', 'PLX');
  const [hold] = (await api.approvals.list({ type: 'WEIGHT_HOLD', status: 'PENDING' })).filter((a) => a.refId === d.gatePassId);
  await api.approvals.approve(hold.id, { finalValues: { releaseReason: 'Customer accepts the short load' } });
  asRole('GS', 'PLX');
  await api.gate.markOut(d.gatePassId, { sealNo: 'SL77881' });
  return { hotel, v, d };
}

describe('MP-23 Happy path and books invariant', () => {
  beforeEach(() => {
    quietMorningSummary();
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
  });

  it('TC-MP23-01 hotel expense over threshold → Plant Head approves → on the party statement and the GST input register', async () => {
    const { hotel, v } = await bookHotelExpense();
    expect(v.status).toBe('PENDING_APPROVAL');
    const partyAcc = api.accounts.partyAccountId(HOTEL_VENDOR);
    const before = await api.accounts.statement({ accountId: partyAcc });

    asRole('PH', 'PLX');
    const mine = (await api.approvals.list({ type: 'EXPENSE_VOUCHER', status: 'PENDING' })).filter((a) => a.refId === v.id);
    expect(mine).toHaveLength(1);
    await api.approvals.approve(mine[0].id);

    asRole('AC', 'PLX');
    const posted = await api.accounts.voucher(v.id);
    expect(posted.status).toBe('POSTED');
    expect(posted.no).toMatch(/^PLX\/DE\/26-27\/\d{4}$/);
    const stmt = await api.accounts.statement({ accountId: partyAcc });
    const row = stmt.rows.find((r) => r.sourceId === v.id)!;
    expect(row).toMatchObject({ voucherNo: posted.no, credit: 33600, debit: 0 });
    expect(stmt.closing).toBe(before.closing - 33600);
    expect((await api.accounts.statement({ accountId: hotel.id })).rows.find((r) => r.sourceId === v.id)?.debit).toBe(30000);

    const gst = await api.accounts.gstInputRegister(today().slice(0, 7));
    expect(gst.rows.find((r) => r.sourceId === v.id)).toMatchObject({ sourceType: 'DE', billNo: 'RR/2701', taxable: 30000, cgst: 1800, sgst: 1800, igst: 0 });
  });

  it('TC-MP23-02 a dispatch truck weighed short is held at the gate until the Plant Head releases it, then goes OUT', async () => {
    const d = await shortDispatch();
    asRole('SD', 'PLX');
    expect(await api.sales.dispatchWeight(d.id)).toMatchObject({ loadedNet: 4900, invoicedKg: 5000, diffKg: -100, withinTolerance: false, hold: { status: 'PENDING' } });
    asRole('GS', 'PLX');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL77881' })).rejects.toMatchObject({ code: 'EXIT_BLOCKED' });

    asRole('PH', 'PLX');
    const [hold] = (await api.approvals.list({ type: 'WEIGHT_HOLD', status: 'PENDING' })).filter((a) => a.refId === d.gatePassId);
    await api.approvals.approve(hold.id, { finalValues: { releaseReason: 'Customer accepts the short load' } });

    asRole('GS', 'PLX');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL77881' })).resolves.toMatchObject({ status: 'CLOSED' });
  });

  it('TC-MP23-03 after the journey, debits equal credits for PLX and PLM, in total and month by month', async () => {
    const { d } = await journey();
    for (const plant of PLANTS) {
      asRole('AC', plant);
      const all = await books();
      expect(all.dr, plant).toBeGreaterThan(0);
      expect(all.dr, plant).toBe(all.cr);
      const months = [...new Set((await api.accounts.vouchers()).map((v) => v.date.slice(0, 7)))].sort();
      expect(months.length, plant).toBeGreaterThan(0);
      for (const m of months) {
        const p = await books({ from: `${m}-01`, to: `${m}-31` });
        expect(p.dr, `${plant} ${m}`).toBe(p.cr);
      }
    }
    // The journey's Tax invoice has exactly one posting set on the customer.
    asRole('AC', 'PLX');
    const inv = (await api.sales.dispatch(d.id)).invoiceId!;
    const cust = await api.accounts.statement({ accountId: api.accounts.partyAccountId('C-02') });
    expect(cust.rows.filter((r) => r.sourceId === inv)).toHaveLength(1);
  });

  it('TC-MPRV-13 the trial balance of each plant agrees with its account statements and balances (what the e2e journey checks)', async () => {
    await journey();
    for (const plant of PLANTS) {
      asRole('AC', plant);
      const fromStatements = await books();
      const tb = await api.accounts.trialBalance(plant);
      expect(tb.plant).toBe(plant);
      expect(tb.entries, plant).toBeGreaterThan(0);
      expect(paise(tb.debit), plant).toBe(fromStatements.dr);
      expect(paise(tb.credit), plant).toBe(fromStatements.cr);
      expect(tb.debit, plant).toBe(tb.credit);
    }
    // Any role, any active plant: the e2e journey reads both plants without switching.
    asRole('GS', 'PLX');
    expect((await api.accounts.trialBalance('PLM')).plant).toBe('PLM');
  });
});
