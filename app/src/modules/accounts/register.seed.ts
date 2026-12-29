// Accounts lane: standard ledger accounts for both plants. Part of the master data (survives Fresh start).
import { registerSeed } from '@/data/seed.registry';
import type { PlantCode } from '@/types';
import { STANDARD_ACCOUNTS, stdAccountId, type StandardAccount } from './service';

registerSeed({
  id: 'accounts.standard',
  fixture: 'empty',
  order: 10,
  build(db, ctx) {
    for (const plant of ['PLX', 'PLM'] as PlantCode[]) {
      for (const [code, a] of Object.entries(STANDARD_ACCOUNTS)) {
        const id = stdAccountId(plant, code as StandardAccount);
        db.accounts[id] = { id, plant, name: a.name, head: a.head, active: true, system: true, createdAt: ctx.now.toISOString() };
      }
    }
  },
});
