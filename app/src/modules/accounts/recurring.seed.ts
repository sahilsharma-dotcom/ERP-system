/**
 * Demo masters for recurring vouchers (ticket 18): PLX's office rent, security contract and electricity,
 * with their expense accounts and service vendors. Master data, so they survive Fresh start. The first
 * period of each is the first one due from the seed day, so nothing is drafted until it falls due.
 */
import type { DbDraft } from '@/store/db';
import type { SeedContext } from '@/data/seed.registry';
import type { Party } from '@/types';
import { partyAccountId } from './service';
import { firstPeriodFrom } from './recurring.logic';
import type { RecurringVoucher } from './recurring.types';

const ACCOUNTS = [
  { id: 'PLX-ACC-RENT', name: 'Rent', hsnSac: '997212', gstRate: 18 },
  { id: 'PLX-ACC-SECURITY', name: 'Security Charges', hsnSac: '998525', gstRate: 18 },
  { id: 'PLX-ACC-POWER', name: 'Electricity Charges', hsnSac: '27160000', gstRate: 0 },
] as const;

const VENDORS: { id: string; name: string; line1: string; gstin: string }[] = [
  { id: 'PLX-SVC-01', name: 'Kashipur Road Properties', line1: '18 Kashipur Road', gstin: '05AAKFK4120B1Z3' },
  { id: 'PLX-SVC-02', name: 'Terai Guarding Services', line1: 'Plot 7, Transit Camp', gstin: '05AAGFT2214C1Z8' },
  { id: 'PLX-SVC-03', name: 'Rudrapur Power Distribution', line1: 'Power House Road', gstin: '05AACCR3381D1Z1' },
];

const DEFS = [
  { id: 'PLX-RCV-RENT', name: 'Office rent', vendor: 'PLX-SVC-01', account: ACCOUNTS[0], day: 1, item: 'Office and godown rent', rate: 45000, input: 'GST_INPUT' as const },
  { id: 'PLX-RCV-SECURITY', name: 'Security contract', vendor: 'PLX-SVC-02', account: ACCOUNTS[1], day: 7, item: 'Security guards (4 posts)', rate: 64000, input: 'GST_INPUT' as const },
  { id: 'PLX-RCV-POWER', name: 'Electricity', vendor: 'PLX-SVC-03', account: ACCOUNTS[2], day: 10, item: 'Electricity charges', rate: 182000, input: 'NO_INPUT' as const },
];

export function buildRecurringDemo(db: DbDraft, ctx: SeedContext): void {
  const at = ctx.now.toISOString();
  db.recurringVouchers ??= {};
  for (const a of ACCOUNTS) db.accounts[a.id] = { id: a.id, plant: 'PLX', name: a.name, head: 'EXPENSES', active: true, hsnSac: a.hsnSac, gstRate: a.gstRate, createdAt: at };
  for (const v of VENDORS) {
    const addr = { line1: v.line1, city: 'Rudrapur', stateCode: '05' };
    const p: Party = { id: v.id, plant: 'PLX', type: 'supplier', kind: 'SERVICE', name: v.name, town: 'Rudrapur', gstRegistered: true, gstin: v.gstin, stateCode: '05', billingAddress: addr, paymentTermsDays: 7, createdAt: at };
    db.parties[v.id] = p;
  }
  for (const d of DEFS) {
    const r: RecurringVoucher = {
      id: d.id, plant: 'PLX', name: d.name, frequency: 'MONTHLY', day: d.day, startMonth: firstPeriodFrom(ctx.today, d.day), status: 'ACTIVE',
      partyId: d.vendor, debitAccountId: d.account.id, creditAccountId: partyAccountId(d.vendor), inputType: d.input,
      lines: [{ item: d.item, hsnSac: d.account.hsnSac, unit: 'NOS', nos: 1, billQty: 1, rate: d.rate, gstRate: d.account.gstRate, rcm: false, input: d.input === 'GST_INPUT' }],
      narration: d.name, drafts: {}, createdBy: 'AC', createdAt: at,
    };
    db.recurringVouchers[r.id] = r;
  }
}
