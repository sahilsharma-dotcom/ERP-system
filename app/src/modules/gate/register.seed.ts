// Owned by the gate lane: seeds. Auto-loaded by src/app/bootstrap.ts.
import { registerSeed } from '@/data/seed.registry';
import { buildGateDemo, buildPlmReturnables, buildPlxReturnables } from './seed';

registerSeed({ id: 'gate.returnables.plx', fixture: 'procurement', order: 40, build: buildPlxReturnables });
registerSeed({ id: 'gate.returnables.plm', fixture: 'laminators', order: 40, build: buildPlmReturnables });
registerSeed({ id: 'gate.demo', fixture: 'demo', order: 96, build: buildGateDemo });
