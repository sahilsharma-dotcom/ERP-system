/** Test-only helpers: build stock state directly through the ledger (refType OPENING). */
import { transact } from '@/store/db';
import { postStockMovement } from '@/lib/stock';
import { istAt } from '@/lib/time';
import type { Lot, ShiftLog } from '@/types';

export interface OpeningRow {
  itemId: string;
  gradeId?: string;
  zone: string; // zone code, e.g. 'BALE_YARD'
  qty: number;
  lotId?: string;
  at?: string;
  uom?: string;
}

export function openStock(rows: OpeningRow[], plant: 'PLX' | 'PLM' = 'PLX'): void {
  transact(() => {
    for (const r of rows) {
      postStockMovement({
        plant, itemId: r.itemId, gradeId: r.gradeId, zoneId: `${plant}-${r.zone}`, lotId: r.lotId, qty: r.qty,
        uom: r.uom ?? 'kg', refType: 'OPENING', refId: 'opening', refNo: 'Opening', at: r.at,
      });
    }
  });
}

export function makeLot(over: Partial<Lot> & Pick<Lot, 'id' | 'itemId' | 'zoneId'>): Lot {
  const lot: Lot = {
    plant: 'PLX', lotNo: `PLX/LOT/26-27/${over.id.replace(/\D/g, '').padStart(4, '0')}`, qty: 0, source: 'SHIFT_LOG',
    sourceId: 'sl_x', producedAt: '2026-12-20T04:00:00.000Z', qcStatus: 'PASSED', blocked: false, qcHistory: [], ...over,
  };
  transact((db) => {
    db.lots[lot.id] = lot;
  });
  return lot;
}

/** The standard picture for S-40: Bale Yard 90,000 kg in 3 grades, WIP 12,000 kg (2,000 held). */
export function standardZones(): void {
  makeLot({ id: 'lot_1', itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', qty: 10000, qcStatus: 'PASSED' });
  makeLot({ id: 'lot_2', itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', qty: 2000, qcStatus: 'HOLD', blocked: true });
  openStock([
    { itemId: 'PET_BALES', gradeId: 'CLEAR', zone: 'BALE_YARD', qty: 60000, at: istAt('2026-12-20', 9).toISOString() },
    { itemId: 'PET_BALES', gradeId: 'GREEN', zone: 'BALE_YARD', qty: 20000, at: istAt('2026-12-21', 9).toISOString() },
    { itemId: 'PET_BALES', gradeId: 'MIXED', zone: 'BALE_YARD', qty: 10000, at: istAt('2026-12-22', 9).toISOString() },
    { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zone: 'WIP', qty: 10000, lotId: 'lot_1' },
    { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zone: 'WIP', qty: 2000, lotId: 'lot_2' },
  ]);
}

/** Insert historical shift logs (no stock posted), one per day, for consumption math. */
export function shiftLogsFor(itemId: string, gradeId: string | undefined, kgPerDay: number[], today = '2026-12-23'): void {
  transact((db) => {
    kgPerDay.forEach((kg, i) => {
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - (i + 1));
      const date = d.toISOString().slice(0, 10);
      const id = `sl_t${itemId}${i}`;
      const log: ShiftLog = {
        id, plant: 'PLX', date, shift: 'A', machineId: 'PLX-HW-01', stage: 'HOT_WASH',
        input: { itemId, gradeId, zoneId: 'PLX-BALE_YARD', kg }, output: { itemId: 'PET_FLAKES', kg: kg * 0.85 },
        waste: [], downtime: [], yieldPct: 85, unaccountedKg: 0, supervisor: 'Vikram Rawat', seeded: true,
        createdAt: istAt(date, 13).toISOString(),
      };
      db.shiftLogs[id] = log;
    });
  });
}
