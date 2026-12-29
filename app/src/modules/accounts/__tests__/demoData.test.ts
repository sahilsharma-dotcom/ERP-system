import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { asRole, freezeTime, loadFixture } from '@/test/helpers';
import { loadFreshStart } from '@/data/fixtures';
import { addDays, today } from '@/lib/time';
import { isValidGSTIN } from '@/lib/gstin';
import { findBrands } from '@/modules/demo/denylist';
import { search } from '@/modules/search/service';
import { getDb } from '@/store/db';
import type { PlantCode } from '@/types';
import type { Voucher } from '../types';

const PLANTS: PlantCode[] = ['PLX', 'PLM'];
const paise = (n: number) => Math.round(n * 100);
const count = (vs: Voucher[], type: Voucher['type'], status: Voucher['status'] = 'POSTED') => vs.filter((v) => v.type === type && v.status === status).length;

/** Sum of debits and credits over every account statement of the active plant. */
async function trialTotals() {
  const accounts = await api.accounts.list({ includeInactive: true });
  let dr = 0;
  let cr = 0;
  for (const a of accounts) {
    const s = await api.accounts.statement({ accountId: a.id });
    dr += paise(s.totalDebit);
    cr += paise(s.totalCredit);
  }
  return { dr, cr };
}

describe('MP-10 Accounts demo data', () => {
  it('TC-MP10-01 Demo data holds about 30 days of expenses, payments, receipts, journals and a debit note in each plant', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    const t = today();
    const vs = await api.accounts.vouchers();
    expect(count(vs, 'DE')).toBeGreaterThanOrEqual(8);
    expect(count(vs, 'PV')).toBeGreaterThanOrEqual(4);
    expect(count(vs, 'RV')).toBeGreaterThanOrEqual(3);
    expect(count(vs, 'JV')).toBeGreaterThanOrEqual(2);
    expect(count(vs, 'DBN')).toBeGreaterThanOrEqual(1);
    // Some expenses over the threshold wait for the Plant Head.
    const threshold = await api.accounts.expenseApprovalThreshold();
    const pending = await api.accounts.pendingExpenses();
    expect(pending.length).toBeGreaterThanOrEqual(2);
    for (const p of pending) expect(p.net).toBeGreaterThan(threshold);
    asRole('PH', 'PLX');
    const inbox = await api.approvals.list({ status: 'PENDING' });
    expect(inbox.filter((a) => a.type === 'EXPENSE_VOUCHER')).toHaveLength(pending.length);
    // Spread over the last 30 days, nothing in the future.
    const dates = vs.map((v) => v.date).sort();
    expect(dates[0] <= addDays(t, -25)).toBe(true);
    expect(dates[0] >= addDays(t, -30)).toBe(true);
    expect(dates[dates.length - 1] <= t).toBe(true);
    // Entered in date order: within a type, numbers rise with the date.
    for (const type of ['DE', 'PV', 'RV', 'JV'] as const) {
      const numbered = vs.filter((v) => v.type === type && v.no).sort((a, b) => a.no!.localeCompare(b.no!));
      const ds = numbered.map((v) => v.date);
      expect(ds, type).toEqual([...ds].sort());
    }

    asRole('AC', 'PLM');
    const plm = await api.accounts.vouchers();
    for (const type of ['DE', 'PV', 'RV', 'JV'] as const) expect(count(plm, type), `PLM ${type}`).toBeGreaterThanOrEqual(1);
  });

  it('TC-MP10-02 debits equal credits for each plant across all demo data', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    for (const plant of PLANTS) {
      asRole('AC', plant);
      const { dr, cr } = await trialTotals();
      expect(dr, plant).toBeGreaterThan(0);
      expect(dr, plant).toBe(cr);
    }
  });

  it('TC-MP10-03 every demo Purchase bill, bill payment and invoice has exactly one posting set', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    const db = getDb();
    for (const plant of PLANTS) {
      asRole('AC', plant);
      const pvs = await api.accounts.vouchers({ type: 'PV' });
      for (const b of Object.values(db.bills).filter((x) => x.plant === plant)) {
        const s = await api.accounts.statement({ accountId: api.accounts.partyAccountId(b.supplierId) });
        const rows = s.rows.filter((r) => r.sourceId === b.id);
        expect(rows, b.billNo).toHaveLength(1);
        expect(rows[0].credit, b.billNo).toBe(b.total);
        const purchases = await api.accounts.statement({ accountId: api.accounts.std(plant, 'PURCHASES') });
        expect(purchases.rows.filter((r) => r.sourceId === b.id), b.billNo).toHaveLength(1);
        const paid = pvs.filter((v) => v.origin?.id === b.id || v.payment?.adjustments.some((a) => a.id === b.id));
        expect(paid, b.billNo).toHaveLength(b.payments.length);
      }
      for (const inv of Object.values(db.invoices).filter((x) => x.plant === plant)) {
        const s = await api.accounts.statement({ accountId: api.accounts.partyAccountId(inv.customerId) });
        const rows = s.rows.filter((r) => r.sourceId === inv.id);
        expect(rows, inv.invoiceNo).toHaveLength(inv.status === 'CANCELLED' ? 2 : 1);
        expect(rows[0].debit, inv.invoiceNo).toBe(inv.total);
      }
    }
  });

  it('TC-MP10-04 demo parties stay generic: no brands, placeholder GSTINs that validate', () => {
    loadFixture('demo');
    const db = getDb();
    expect(findBrands({ parties: db.parties, accounts: db.accounts, vouchers: db.vouchers })).toEqual([]);
    for (const p of Object.values(db.parties)) if (p.gstRegistered) expect(isValidGSTIN(p.gstin), p.name).toBe(true);
  });

  it('TC-MP10-05 demo dates follow the clock', async () => {
    freezeTime('2027-03-15T10:00:00+05:30');
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    const t = today();
    const vs = await api.accounts.vouchers();
    expect(vs.length).toBeGreaterThan(15);
    for (const v of vs) {
      expect(v.date >= addDays(t, -30), v.no).toBe(true);
      expect(v.date <= t, v.no).toBe(true);
    }
    asRole('AC', 'PLX');
    const { dr, cr } = await trialTotals();
    expect(dr).toBe(cr);
  });
});

describe('MP-10 Global search finds vouchers', () => {
  it('TC-MP10-06 search finds a voucher by number, party and vendor Bill No', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    const de = (await api.accounts.vouchers({ type: 'DE', status: 'POSTED' }))[0];
    const hits = (q: string) => search(q).groups.find((g) => g.id === 'vouchers')?.hits ?? [];
    const byNo = hits(de.no!);
    expect(byNo[0]).toMatchObject({ id: de.id, title: de.no, path: `/accounts/vouchers/${de.id}` });
    expect(hits(de.expense!.billNo).map((h) => h.id)).toContain(de.id);
    expect(hits(de.expense!.billFrom.name).map((h) => h.id)).toContain(de.id);
    // A receipt is found by its customer, a payment by its vendor.
    const rv = (await api.accounts.vouchers({ type: 'RV' }))[0];
    const customer = getDb().parties[rv.receipt!.partyId].name;
    expect(hits(customer).map((h) => h.id)).toContain(rv.id);
    // Roles without Accounts access get no voucher hits.
    asRole('GS', 'PLX');
    expect(hits(de.no!)).toEqual([]);
  });
});

describe('MP-10 Fresh start', () => {
  it('TC-MP10-07 Fresh start keeps accounts and cost centres; vouchers, approvals and balances are gone', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'AC' });
    const accounts = (await api.accounts.list({ includeInactive: true })).length;
    const centres = (await api.accounts.costCentres({ includeInactive: true })).length;
    expect((await api.accounts.vouchers()).length).toBeGreaterThan(0);
    loadFreshStart();
    asRole('AC', 'PLX');
    expect((await api.accounts.list({ includeInactive: true })).length).toBe(accounts);
    expect((await api.accounts.costCentres({ includeInactive: true })).length).toBe(centres);
    expect(await api.accounts.vouchers()).toEqual([]);
    expect(await api.accounts.pendingExpenses()).toEqual([]);
    const { creditors, debtors } = await api.accounts.partyBalances();
    expect(creditors).toEqual([]);
    expect(debtors).toEqual([]);
  });
});
