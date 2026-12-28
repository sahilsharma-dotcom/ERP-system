// Owned by the packaging lane: domain-event subscriptions and the `laminators` seeds. UI registrations live in register.ui.tsx.
import { on } from '@/lib/events';
import { registerSeed } from '@/data/seed.registry';
import { createProductionOrdersFor, onShiftLogPosted } from './pro.service';
import { buildLaminatorsExtras, buildLaminatorsOrders } from './seed';

// S-63 AC1: a confirmed SO with made-to-order bag lines → production orders (inside the SO transaction).
on('so.confirmed', ({ soId }) => { createProductionOrdersFor(soId); });
// S-63 AC5: shift logs against an order advance its progress; baled output is reserved (S-64).
on('shiftLog.posted', ({ shiftLogId, productionOrderId }) => onShiftLogPosted(shiftLogId, productionOrderId));

registerSeed({ id: 'packaging.laminators', fixture: 'laminators', order: 30, build: buildLaminatorsExtras });
// Needs PLM customers (sales seed, order 10) — present in `demo`; skipped when absent.
registerSeed({ id: 'packaging.orders', fixture: 'laminators', order: 35, build: buildLaminatorsOrders });
