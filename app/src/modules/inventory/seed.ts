/** Inventory-lane seed: opening stock for PLX Stores (consumables & spares) plus a few past material issues. */
import { postStockMovement } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { istAt, addDays } from '@/lib/time';
import type { DbDraft } from '@/store/db';
import type { SeedContext } from '@/data/seed.registry';
import type { MaterialIssue } from '@/types';

const OPENING: { itemId: string; qty: number }[] = [
  { itemId: 'CONS_CAUSTIC', qty: 1500 }, // below min 2,000 · 3.75 days → amber alert for the demo
  { itemId: 'CONS_DETERGENT', qty: 900 },
  { itemId: 'CONS_SPIN_FINISH', qty: 600 },
  { itemId: 'SPARE_GRINDER_BLADE', qty: 8 },
  { itemId: 'SPARE_BEARING', qty: 24 },
  { itemId: 'SPARE_SCREEN_MESH', qty: 10 },
];

const ISSUES: { daysAgo: number; itemId: string; qty: number; machineId: string; requestedBy: string; remark: string }[] = [
  { daysAgo: 3, itemId: 'SPARE_GRINDER_BLADE', qty: 2, machineId: 'PLX-GR-02', requestedBy: 'Vikram Rawat', remark: 'Blade change, dull edges' },
  { daysAgo: 2, itemId: 'SPARE_SCREEN_MESH', qty: 1, machineId: 'PLX-HW-02', requestedBy: 'Vikram Rawat', remark: 'Screen choke on Wash Line 2' },
  { daysAgo: 1, itemId: 'SPARE_BEARING', qty: 4, machineId: 'PLX-DR-01', requestedBy: 'Deepak Negi', remark: 'Planned maintenance' },
];

export function buildInventorySeed(db: DbDraft, ctx: SeedContext): void {
  const plant = 'PLX' as const;
  const zoneId = `${plant}-STORES`;
  const openAt = istAt(addDays(ctx.today, -30), 9).toISOString();
  for (const o of OPENING) {
    const item = db.items[o.itemId];
    if (!item) continue;
    postStockMovement({ plant, itemId: o.itemId, zoneId, qty: o.qty, uom: item.uom, refType: 'OPENING', refId: 'opening-plx-stores', refNo: 'Opening balance', at: openAt });
  }
  ISSUES.forEach((x, i) => {
    const item = db.items[x.itemId];
    if (!item || !db.machines[x.machineId]) return;
    const date = addDays(ctx.today, -x.daysAgo);
    const at = istAt(date, 10 + i, 15);
    const id = `mi_seed_${i + 1}`;
    const miNo = docNumber.next(plant, 'MI', at);
    postStockMovement({ plant, itemId: x.itemId, zoneId, qty: -x.qty, uom: item.uom, refType: 'MI', refId: id, refNo: miNo, at: at.toISOString() });
    const mi: MaterialIssue = { id, plant, miNo, itemId: x.itemId, qty: x.qty, machineId: x.machineId, requestedBy: x.requestedBy, remark: x.remark, createdAt: at.toISOString() };
    db.materialIssues[id] = mi;
  });
}
