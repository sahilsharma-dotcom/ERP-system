// Demo lane registrations (S-B0 seeds). Auto-loaded by src/app/bootstrap.ts. The guide UI registers in register.guide.tsx.
import { registerSeed } from '@/data/seed.registry';
import { buildDemoInventory, buildDemoSales, buildDemoToday, buildPlmBalance } from './seed';

registerSeed({ id: 'demo.plm-balance', fixture: 'demo', order: 90, build: buildPlmBalance });
registerSeed({ id: 'demo.today', fixture: 'demo', order: 91, build: buildDemoToday });
registerSeed({ id: 'demo.sales', fixture: 'demo', order: 92, build: buildDemoSales });
registerSeed({ id: 'demo.inventory', fixture: 'demo', order: 93, build: (db) => buildDemoInventory(db) });
