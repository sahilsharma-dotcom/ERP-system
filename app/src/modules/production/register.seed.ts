// Production-lane fixtures: `production` (PLX opening stock + 30 days of shift logs + lots) and `laminators` (PLM logs).
import { registerSeed } from '@/data/seed.registry';
import { buildLaminatorsHistory, buildProductionHistory, buildProductionOpening } from './seed';

registerSeed({ id: 'production.opening', fixture: 'production', order: 10, build: buildProductionOpening });
registerSeed({ id: 'production.history', fixture: 'production', order: 20, build: buildProductionHistory });
registerSeed({ id: 'production.laminators', fixture: 'laminators', order: 20, build: buildLaminatorsHistory });
