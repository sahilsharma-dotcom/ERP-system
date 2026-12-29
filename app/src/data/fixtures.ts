import { emptyDb, type CollectionName } from '@/store/schema';
import { getDb, replaceDb, transact } from '@/store/db';
import { istDate, now } from '@/lib/time';
import { seedsFor, type FixtureName } from './seed.registry';
import { PLM_MACHINES, PLX_MACHINES } from './base';
import type { PlantCode } from '@/types';

/** Replace the db with a freshly built fixture. Deterministic for a given clock. */
export function loadFixture(name: FixtureName = 'demo'): void {
  replaceDb(emptyDb());
  const n = now();
  const ctx = { now: n, today: istDate(n), fixture: name };
  transact((db) => {
    for (const s of seedsFor(name)) s.build(db, ctx);
    db.meta = { fixture: name, seededAt: n.toISOString() };
  });
}

/** Master data a fresh start keeps. Everything else (stock, documents, logs, approvals) is cleared. */
const MASTER_COLLECTIONS: CollectionName[] = ['items', 'grades', 'zones', 'machines', 'stages', 'parties', 'priceList', 'accounts', 'costCentres', 'recurringVouchers'];
/** kv keys a fresh start keeps (greeting, dashboard targets). */
const KEEP_KV = /^(hello:|dashboard:targets:)/;

/**
 * Fresh start: the same plants, catalogue, machines, dealers, customers and price list as the demo,
 * but no history: empty zones, no documents, no shift logs, no approvals. Doc numbers restart at 0001.
 * For experimenting from a clean slate.
 */
export function loadFreshStart(): void {
  // Ticket 16: automation rule switches/settings survive Fresh start.
  const keptAutomations = Object.fromEntries(Object.entries(getDb().settings).map(([p, s]) => [p, s?.automations]));
  // Ticket 18: recurring definitions survive too, while their party and accounts still exist after the reset.
  const keptRecurring = Object.values(getDb().recurringVouchers ?? {});
  loadFixture('demo');
  transact((db) => {
    for (const [p, a] of Object.entries(keptAutomations)) if (a && db.settings[p as PlantCode]) db.settings[p as PlantCode]!.automations = a;
    db.recurringVouchers ??= {};
    for (const r of keptRecurring) {
      const accOk = (id: string) => db.accounts[id] || (id.startsWith('party:') && db.parties[id.slice(6)]);
      if (db.parties[r.partyId] && accOk(r.debitAccountId) && accOk(r.creditAccountId)) db.recurringVouchers[r.id] = r;
    }
  });
  const base = new Map([...PLX_MACHINES, ...PLM_MACHINES].map((m) => [m.id, m.status]));
  transact((db) => {
    const fresh = emptyDb();
    for (const c of MASTER_COLLECTIONS) (fresh as Record<string, unknown>)[c] = db[c];
    fresh.plants = db.plants;
    fresh.settings = db.settings;
    // Keep id counters so new masters never collide with kept ones; restart document numbers.
    fresh.counters = Object.fromEntries(Object.entries(db.counters).filter(([k]) => k.startsWith('id:')));
    fresh.kv = Object.fromEntries(Object.entries(db.kv).filter(([k]) => KEEP_KV.test(k)));
    fresh.meta = { fixture: 'fresh', seededAt: db.meta.seededAt };
    for (const m of Object.values(fresh.machines)) {
      const s = base.get(m.id);
      if (s) m.status = s;
    }
    Object.assign(db, fresh);
  });
}

export type DataMode = 'demo' | 'fresh';
/** Which data set the app is running on. Any test fixture counts as demo. */
export const dataMode = (): DataMode => (getDb().meta.fixture === 'fresh' ? 'fresh' : 'demo');
