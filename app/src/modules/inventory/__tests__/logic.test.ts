import { buildLedger, coverBand, daysOfCover, toAltUom } from '../logic';
import { istAt } from '@/lib/time';
import type { Item, StockMovement } from '@/types';

const bales = { id: 'PET_BALES', uom: 'kg', altUom: { uom: 'bales', factor: 250 } } as Item;
const noAlt = { id: 'CONS_CAUSTIC', uom: 'kg' } as Item;

const mv = (qty: number, refType: StockMovement['refType'], date: string, extra: Partial<StockMovement> = {}): StockMovement => ({
  id: `mv_${date}_${qty}`, plant: 'PLX', itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', qty, uom: 'kg',
  refType, refId: `${refType}_1`, refNo: `PLX/${refType}/1`, at: istAt(date, 10).toISOString(), ...extra,
});

describe('S-40 alternative UOM', () => {
  it('TC-S40-04 toAltUom(90000, 1 bale = 250 kg) → 360 bales', () => {
    expect(toAltUom(90000, bales)).toBe('360 bales');
    expect(toAltUom(1100, bales)).toBe('4.4 bales');
  });
  it('TC-S40-05 an item with no alternative UOM returns null', () => {
    expect(toAltUom(500, noAlt)).toBeNull();
  });
});

describe('S-41 ledger math', () => {
  it('TC-S41-01 running balances in date order', () => {
    const l = buildLedger([mv(200, 'ZT', '2026-12-12'), mv(1000, 'GRN', '2026-12-10'), mv(-400, 'SHIFT_LOG', '2026-12-11')]);
    expect(l.rows.map((r) => r.refType)).toEqual(['GRN', 'SHIFT_LOG', 'ZT']);
    expect(l.rows.map((r) => r.balance)).toEqual([1000, 600, 800]);
    expect(l.rows.map((r) => [r.inQty, r.outQty])).toEqual([[1000, 0], [0, 400], [200, 0]]);
    expect(l.opening).toBe(0);
    expect(l.closing).toBe(800);
  });

  it('TC-S41-03 opening/closing for a date range; outside movements excluded', () => {
    const l = buildLedger(
      [mv(5000, 'GRN', '2026-12-05'), mv(-1000, 'SHIFT_LOG', '2026-12-09'), mv(2000, 'GRN', '2026-12-10'),
        mv(-500, 'SHIFT_LOG', '2026-12-20'), mv(9999, 'GRN', '2026-12-21')],
      { from: '2026-12-10', to: '2026-12-20' },
    );
    expect(l.opening).toBe(4000);
    expect(l.rows).toHaveLength(2);
    expect(l.rows.map((r) => r.balance)).toEqual([6000, 5500]);
    expect(l.closing).toBe(5500);
    expect(l.totalIn).toBe(2000);
    expect(l.totalOut).toBe(500);
  });
});

describe('S-43 cover math', () => {
  it('TC-S43-03 daysOfCover(90000, 50000) = 1.8', () => {
    expect(daysOfCover(90000, 50000)).toBe(1.8);
  });
  it('TC-S43-04 coverBand thresholds', () => {
    expect(coverBand(1.99)).toBe('RED');
    expect(coverBand(2.0)).toBe('AMBER');
    expect(coverBand(4.99)).toBe('AMBER');
    expect(coverBand(5.0)).toBe('OK');
  });
  it('TC-S43-05 consumption 0 → Infinity (band OK)', () => {
    expect(daysOfCover(1000, 0)).toBe(Infinity);
    expect(coverBand(Infinity)).toBe('OK');
  });
});
