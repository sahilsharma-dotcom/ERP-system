import { registerSeed } from '../seed.registry';
import { theme } from '@/theme/theme.config';
import { PLX_GRADES, PLX_ITEMS, PLX_MACHINES, PLX_STAGES, PLX_ZONES } from './plx';
import { PLM_GRADES, PLM_ITEMS, PLM_MACHINES, PLM_STAGES, PLM_ZONES } from './plm';
import type { PlantCode, PlantSettings } from '@/types';

export * from './plx';
export * from './plm';

export const DEFAULT_SETTINGS = (plant: PlantCode): PlantSettings => ({
  plant,
  rateThresholdPct: 5,
  discountThresholdPct: 3,
  paymentDays: 1,
  sortingTolerancePct: 0.5,
  unaccountedRemarkPct: 2,
  defaultBagsPerBale: 500,
  dispatchWeightTolerancePct: 0.5,
  expenseApprovalThreshold: 25000,
  paymentRunThreshold: 500000,
});

/** S-01 AC6: plants, zones, item & grade catalogue, machines and stage config for both plants. */
registerSeed({
  id: 'base.catalogue',
  fixture: 'empty',
  order: 0,
  build(db) {
    for (const code of ['PLX', 'PLM'] as PlantCode[]) {
      const b = theme.plants[code];
      db.plants[code] = {
        code, name: b.shortName, legalName: b.legalName, division: b.division, city: b.city,
        stateCode: b.stateCode, gstin: b.gstin, docPrefix: code,
      };
      db.settings[code] = DEFAULT_SETTINGS(code);
    }
    for (const z of [...PLX_ZONES, ...PLM_ZONES]) db.zones[z.id] = z;
    for (const x of [...PLX_ITEMS, ...PLM_ITEMS]) db.items[x.id] = x;
    for (const x of [...PLX_GRADES, ...PLM_GRADES]) db.grades[x.id] = x;
    for (const x of [...PLX_STAGES, ...PLM_STAGES]) db.stages[`${x.plant}-${x.id}`] = x;
    for (const x of [...PLX_MACHINES, ...PLM_MACHINES]) db.machines[x.id] = x;
    db.kv['hello:PLX'] = 'Namaste PLX';
    db.kv['hello:PLM'] = 'Namaste PLM';
  },
});
