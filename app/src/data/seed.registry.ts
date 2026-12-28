import { createRegistry } from '@/lib/registry';
import type { DbDraft } from '@/store/db';

/**
 * Named fixtures (.scratch/erp-prototype/test-cases/README.md). A fixture includes its parents' seeds.
 * `demo` (S-B0) includes everything and is what the app boots with.
 */
export type FixtureName = 'empty' | 'procurement' | 'production' | 'sales' | 'laminators' | 'demo';

export const FIXTURE_PARENTS: Record<FixtureName, FixtureName[]> = {
  empty: [],
  procurement: ['empty'],
  production: ['empty'],
  sales: ['production'],
  laminators: ['empty'],
  demo: ['procurement', 'sales', 'laminators'],
};

export function fixtureClosure(name: FixtureName): Set<FixtureName> {
  const out = new Set<FixtureName>();
  const visit = (n: FixtureName) => {
    if (out.has(n)) return;
    out.add(n);
    FIXTURE_PARENTS[n].forEach(visit);
  };
  visit(name);
  return out;
}

export interface SeedContext {
  /** The clock at seed time. ALL seed dates must be relative to this (S-B0 AC2). */
  now: Date;
  /** IST date of `now`, YYYY-MM-DD. */
  today: string;
  fixture: FixtureName;
}

export interface SeedEntry {
  id: string;
  /** The smallest fixture that contains this seed. */
  fixture: FixtureName;
  /** Lower runs first. Base catalogue = 0, masters 10, history 20+, demo story 90. */
  order?: number;
  /** Mutate the draft. You may call lib functions (postStockMovement with explicit `plant`, docNumber...). */
  build: (db: DbDraft, ctx: SeedContext) => void;
}

const reg = createRegistry<SeedEntry>('seed');

export const registerSeed = (s: SeedEntry): SeedEntry => reg.register(s);
export const listSeeds = (): SeedEntry[] => reg.list();
/** Test-only. */
export const __unregisterSeed = (id: string) => reg.unregister(id);

export function seedsFor(name: FixtureName): SeedEntry[] {
  const inc = fixtureClosure(name);
  return listSeeds()
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => inc.has(s.fixture))
    .sort((a, b) => (a.s.order ?? 50) - (b.s.order ?? 50) || a.i - b.i)
    .map(({ s }) => s);
}
