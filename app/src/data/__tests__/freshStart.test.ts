import { loadFixture, loadFreshStart, dataMode } from '../fixtures';
import { getDb } from '@/store/db';
import { getStock } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { PLX_MACHINES } from '../base';

describe('Fresh start data mode', () => {
  it('keeps masters (catalogue, machines, parties, price list) but no transactions', () => {
    loadFixture('demo');
    const demo = getDb();
    expect(Object.keys(demo.shiftLogs).length).toBeGreaterThan(0);
    const parties = Object.keys(demo.parties).length;
    const prices = Object.keys(demo.priceList).length;

    loadFreshStart();
    const db = getDb();
    expect(db.meta.fixture).toBe('fresh');
    expect(dataMode()).toBe('fresh');
    expect(Object.keys(db.items).length).toBeGreaterThan(0);
    expect(Object.keys(db.zones).length).toBeGreaterThan(0);
    expect(Object.keys(db.machines).length).toBeGreaterThan(0);
    expect(Object.keys(db.parties).length).toBe(parties);
    expect(Object.keys(db.priceList).length).toBe(prices);
    expect(db.plants.PLX && db.plants.PLM).toBeTruthy();
    for (const c of ['stockMovements', 'lots', 'gatePasses', 'scrapReceipts', 'purchaseOrders', 'grns', 'bills', 'shiftLogs',
      'productionOrders', 'quotes', 'salesOrders', 'dispatches', 'invoices', 'scrapSales', 'zoneTransfers', 'materialIssues',
      'approvals', 'purchaseRequests',
      'vouchers', 'postings', 'automationLog', 'outbox',
      'paymentRuns'] as const) {
      expect(Object.keys(db[c]), c).toHaveLength(0);
    }
  });

  it('all zones are empty and machines are back to their catalogue status', () => {
    loadFreshStart();
    const db = getDb();
    expect(getStock({ plant: 'PLX', itemId: 'PET_BALES' })).toBe(0);
    expect(Object.values(db.stockMovements)).toHaveLength(0);
    for (const m of PLX_MACHINES) expect(db.machines[m.id].status).toBe(m.status);
  });

  it('document numbers restart at 0001; ids keep counting so masters never collide', () => {
    loadFixture('demo');
    const idCounters = Object.fromEntries(Object.entries(getDb().counters).filter(([k]) => k.startsWith('id:')));
    loadFreshStart();
    const c = getDb().counters;
    expect(Object.keys(c).some((k) => k.startsWith('doc:'))).toBe(false);
    for (const [k, v] of Object.entries(idCounters)) expect(c[k]).toBe(v);
    expect(docNumber.next('PLX', 'GRN', new Date('2026-12-24T06:00:00Z'))).toBe('PLX/GRN/26-27/0001');
  });

  it('the demo guide progress is cleared but the dashboard greeting stays', () => {
    loadFixture('demo');
    loadFreshStart();
    const kv = getDb().kv;
    expect(kv['hello:PLX']).toBe('Namaste PLX');
    expect(kv['demo.guide']).toBeUndefined();
  });

  it('demo mode reports "demo"', () => {
    loadFixture('demo');
    expect(dataMode()).toBe('demo');
  });
});
