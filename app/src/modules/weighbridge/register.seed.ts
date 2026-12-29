// Owned by the weighbridge module (ticket 15): demo weigh slips consistent with the seeded receipts and dispatches.
import { registerSeed } from '@/data/seed.registry';
import { buildWeighSlipsDemo } from './seed';

registerSeed({ id: 'weighbridge.demo', fixture: 'demo', order: 97, build: buildWeighSlipsDemo });
