// Accounts lane: seeded cost centres per plant (ticket 04). Master data: survives Fresh start.
import { registerSeed } from '@/data/seed.registry';
import type { PlantCode } from '@/types';

export const SEED_COST_CENTRES: Record<PlantCode, string[]> = {
  PLX: ['Washing Line', 'Fibre Line', 'Admin'],
  PLM: ['Tape Line', 'Looms', 'Printing', 'Admin'],
};

/** Stable id of a seeded cost centre, e.g. `PLX-CC-washing-line`. */
export const seedCostCentreId = (plant: PlantCode, name: string): string => `${plant}-CC-${name.toLowerCase().replace(/\s+/g, '-')}`;

registerSeed({
  id: 'accounts.costCentres',
  fixture: 'empty',
  order: 11,
  build(db, ctx) {
    for (const [plant, names] of Object.entries(SEED_COST_CENTRES) as [PlantCode, string[]][]) {
      for (const name of names) {
        const id = seedCostCentreId(plant, name);
        db.costCentres[id] = { id, plant, name, active: true, createdAt: ctx.now.toISOString() };
      }
    }
  },
});
