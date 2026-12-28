import { postStockMovement, getStock, stockBalances, NegativeStockError, UnknownRefError, InvalidQtyError, LotBlockedError, InsufficientStockError } from '../stock';
import { getDb, transact } from '@/store/db';
import type { Lot } from '@/types';
import fs from 'node:fs';
import path from 'node:path';

const base = { itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD', uom: 'kg', refType: 'GRN' as const, refId: 'grn_1' };

function addLot(over: Partial<Lot> = {}): Lot {
  const lot: Lot = {
    id: 'lot_t1', plant: 'PLX', lotNo: 'PLX/LOT/26-27/0001', itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL',
    qty: 2000, zoneId: 'PLX-WIP', source: 'SHIFT_LOG', sourceId: 'sl_1', producedAt: new Date().toISOString(),
    qcStatus: 'PENDING', blocked: false, qcHistory: [], ...over,
  };
  transact((db) => { db.lots[lot.id] = lot; });
  return lot;
}

describe('lib/stock (S-01)', () => {
  it('TC-S01-08 post +1000 then read it back', () => {
    postStockMovement({ ...base, gradeId: 'CLEAR', qty: 1000 });
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD' })).toBe(1000);
  });

  it('TC-S01-09 in then out records two movements with refs', () => {
    postStockMovement({ ...base, qty: 1000 });
    postStockMovement({ ...base, qty: -400, refType: 'SHIFT_LOG', refId: 'sl_9' });
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD' })).toBe(600);
    const mv = Object.values(getDb().stockMovements);
    expect(mv).toHaveLength(2);
    expect(mv.map((m) => [m.refType, m.refId])).toEqual([['GRN', 'grn_1'], ['SHIFT_LOG', 'sl_9']]);
  });

  it('TC-S01-10 negative stock is rejected and nothing is recorded', () => {
    expect(() => postStockMovement({ ...base, qty: -1 })).toThrow(NegativeStockError);
    expect(() => postStockMovement({ ...base, qty: -1 })).toThrow(InsufficientStockError);
    expect(getStock({ itemId: 'PET_BALES' })).toBe(0);
    expect(Object.keys(getDb().stockMovements)).toHaveLength(0);
  });

  it('TC-S01-11 stock across zones', () => {
    postStockMovement({ ...base, qty: 500 });
    postStockMovement({ ...base, zoneId: 'PLX-WIP', qty: 300 });
    expect(getStock({ itemId: 'PET_BALES' })).toBe(800);
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD' })).toBe(500);
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-WIP' })).toBe(300);
  });

  it('TC-S01-12 grades are tracked separately', () => {
    postStockMovement({ ...base, gradeId: 'CLEAR', qty: 700 });
    postStockMovement({ ...base, gradeId: 'GREEN', qty: 200 });
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR' })).toBe(700);
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'GREEN' })).toBe(200);
    // the negative check is per grade: GREEN cannot go below 0 even though CLEAR has stock
    expect(() => postStockMovement({ ...base, gradeId: 'GREEN', qty: -201 })).toThrow(NegativeStockError);
  });

  it('TC-S01-13 balance per lot', () => {
    addLot();
    postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: 'lot_t1', qty: 2000, uom: 'kg', refType: 'SHIFT_LOG', refId: 'sl_1' });
    postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', qty: 500, uom: 'kg', refType: 'SHIFT_LOG', refId: 'sl_2' });
    expect(getStock({ lotId: 'lot_t1' })).toBe(2000);
    expect(getStock({ itemId: 'PET_FLAKES' })).toBe(2500);
  });

  it('TC-S01-14 unknown item or zone', () => {
    expect(() => postStockMovement({ ...base, itemId: 'NOPE', qty: 1 })).toThrow(UnknownRefError);
    expect(() => postStockMovement({ ...base, zoneId: 'PLX-NOPE', qty: 1 })).toThrow(UnknownRefError);
    expect(() => postStockMovement({ ...base, zoneId: 'PLM-WIP', qty: 1 })).toThrow(UnknownRefError); // other plant's zone
  });

  it('TC-S01-15 qty 0 is invalid', () => {
    expect(() => postStockMovement({ ...base, qty: 0 })).toThrow(InvalidQtyError);
    expect(() => postStockMovement({ ...base, qty: Number.NaN })).toThrow(InvalidQtyError);
  });

  it('TC-S30-06 (contract) moving stock out of a blocked lot throws LotBlockedError', () => {
    addLot();
    postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: 'lot_t1', qty: 2000, uom: 'kg', refType: 'SHIFT_LOG', refId: 'sl_1' });
    transact((db) => { db.lots.lot_t1.blocked = true; });
    expect(() => postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: 'lot_t1', qty: -10, uom: 'kg', refType: 'DISPATCH', refId: 'dn_1' })).toThrow(LotBlockedError);
  });

  it('TC-S30-07 (contract) available stock excludes blocked lots', () => {
    addLot({ id: 'lot_h', blocked: true, qcStatus: 'HOLD' });
    postStockMovement({ itemId: 'PET_FLAKES', zoneId: 'PLX-WIP', lotId: 'lot_h', qty: 2000, uom: 'kg', refType: 'SHIFT_LOG', refId: 'sl_1' });
    postStockMovement({ itemId: 'PET_FLAKES', zoneId: 'PLX-WIP', qty: 10000, uom: 'kg', refType: 'SHIFT_LOG', refId: 'sl_2' });
    expect(getStock({ zoneId: 'PLX-WIP' })).toBe(12000);
    expect(getStock({ zoneId: 'PLX-WIP', available: true })).toBe(10000);
  });

  it('a failure inside a transaction rolls back earlier movements', () => {
    expect(() =>
      transact(() => {
        postStockMovement({ ...base, qty: 1000 });
        postStockMovement({ ...base, qty: -5000 });
      }),
    ).toThrow(NegativeStockError);
    expect(getStock({ itemId: 'PET_BALES' })).toBe(0);
    expect(Object.keys(getDb().stockMovements)).toHaveLength(0);
  });

  it('stockBalances groups by item / grade / zone / lot', () => {
    postStockMovement({ ...base, gradeId: 'CLEAR', qty: 700 });
    postStockMovement({ ...base, gradeId: 'CLEAR', qty: -200, refType: 'SHIFT_LOG', refId: 'x' });
    postStockMovement({ ...base, gradeId: 'GREEN', qty: 50 });
    const rows = stockBalances({ zoneId: 'PLX-BALE_YARD' });
    expect(rows.map((r) => [r.gradeId, r.qty])).toEqual([['CLEAR', 500], ['GREEN', 50]]);
    expect(rows[0].lastMovementAt).toBeTruthy();
  });

  it('stock is scoped to the active plant', () => {
    postStockMovement({ ...base, qty: 100 });
    expect(getStock({ itemId: 'PET_BALES', plant: 'PLM' })).toBe(0);
  });

  it('TC-S01-16 architecture: only lib/stock.ts writes stockMovements', () => {
    const root = path.resolve(__dirname, '../..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) { if (f.name !== '__tests__' && f.name !== 'test') walk(p); continue; }
        if (!/\.(ts|tsx)$/.test(f.name) || p.endsWith(path.join('lib', 'stock.ts'))) continue;
        const src = fs.readFileSync(p, 'utf8');
        if (/stockMovements\s*\[[^\]]+\]\s*=|stockMovements\s*=|delete\s+[\w.]*stockMovements/.test(src)) offenders.push(path.relative(root, p));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
