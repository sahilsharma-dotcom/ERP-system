// Accounts Demo data (ticket 10): post the seeded bills/invoices, then the 30-day voucher story. Demo fixture only.
import { registerSeed } from '@/data/seed.registry';
import { buildAccountsBackfill, buildAccountsDemo } from './demo.seed';

registerSeed({ id: 'accounts.backfill', fixture: 'demo', order: 98, build: buildAccountsBackfill });
registerSeed({ id: 'accounts.demo', fixture: 'demo', order: 99, build: buildAccountsDemo });
