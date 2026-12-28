import { describe, expect, it } from 'vitest';
import type { ShiftLog } from '@/types';
import {
  downtimePivot, gradeSummary, rangeForPreset, registrationSplit, salesTotals, toCsv, weightedAvgRate, yieldReport,
} from '../logic';

const machines = [
  { id: 'M1', name: 'Wash Line 1', stage: 'HOT_WASH', targetYield: 85 },
  { id: 'M2', name: 'Wash Line 2', stage: 'HOT_WASH', targetYield: 85 },
  { id: 'M3', name: 'Extruder 1', stage: 'EXTRUSION', targetYield: 95 },
];
const stages = [
  { id: 'HOT_WASH', name: 'Hot wash', order: 2 },
  { id: 'EXTRUSION', name: 'Extrusion', order: 3 },
];

let n = 0;
function log(p: Partial<ShiftLog> & { inKg: number; outKg: number; wasteKg?: number }): ShiftLog {
  n += 1;
  return {
    id: `sl_${n}`, plant: 'PLX', date: p.date ?? '2026-12-20', shift: p.shift ?? 'A', machineId: p.machineId ?? 'M1', stage: p.stage ?? 'HOT_WASH',
    input: { itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD', kg: p.inKg }, output: { itemId: 'PET_FLAKES', kg: p.outKg },
    waste: p.wasteKg ? [{ type: 'DISPOSAL', kg: p.wasteKg }] : [], downtime: p.downtime ?? [],
    yieldPct: (p.outKg / p.inKg) * 100, unaccountedKg: 0, supervisor: 'V', createdAt: '2026-12-20T05:00:00.000Z',
  };
}

describe('S-A0 yieldReport', () => {
  it('TC-SA0-01 one row per machine; sums; weighted yield; gap = yield − target', () => {
    const logs = [
      log({ machineId: 'M1', inKg: 10000, outKg: 8000, wasteKg: 1500 }),
      log({ machineId: 'M1', inKg: 2000, outKg: 1900, wasteKg: 80 }),
      log({ machineId: 'M2', inKg: 5000, outKg: 4500, wasteKg: 400 }),
    ];
    const r = yieldReport(logs, 'MACHINE', { machines, stages });
    expect(r.rows.map((x) => x.key)).toEqual(['M1', 'M2']);
    const m1 = r.rows[0];
    expect(m1.label).toBe('Wash Line 1');
    expect(m1.inputKg).toBe(12000);
    expect(m1.outputKg).toBe(9900);
    expect(m1.wasteKg).toBe(1580);
    expect(m1.logs).toBe(2);
    expect(m1.yieldPct).toBeCloseTo(82.5, 5);
    expect(m1.targetPct).toBe(85);
    expect(m1.gapPts).toBeCloseTo(-2.5, 5);
    expect(r.rows[1].gapPts).toBeCloseTo(5, 5);
  });

  it('TC-SA0-02 grouped yield is weighted (82.5%), not the average of row yields (87.5%)', () => {
    const r = yieldReport([log({ inKg: 10000, outKg: 8000 }), log({ inKg: 2000, outKg: 1900 })], 'MACHINE', { machines, stages });
    expect(r.rows[0].yieldPct).toBeCloseTo(82.5, 5);
    expect(r.rows[0].yieldPct).not.toBeCloseTo(87.5, 1);
  });

  it('TC-SA0-03 groupBy STAGE / SHIFT / DAY keys and totals, plus a grand total row', () => {
    const logs = [
      log({ machineId: 'M1', stage: 'HOT_WASH', shift: 'A', date: '2026-12-20', inKg: 10000, outKg: 8000 }),
      log({ machineId: 'M2', stage: 'HOT_WASH', shift: 'B', date: '2026-12-21', inKg: 2000, outKg: 1900 }),
      log({ machineId: 'M3', stage: 'EXTRUSION', shift: 'A', date: '2026-12-21', inKg: 4000, outKg: 3800 }),
    ];
    const st = yieldReport(logs, 'STAGE', { machines, stages });
    expect(st.rows.map((x) => [x.key, x.label, x.inputKg, x.outputKg])).toEqual([
      ['HOT_WASH', 'Hot wash', 12000, 9900],
      ['EXTRUSION', 'Extrusion', 4000, 3800],
    ]);
    expect(st.rows[0].targetPct).toBe(85);
    const sh = yieldReport(logs, 'SHIFT', { machines, stages });
    expect(sh.rows.map((x) => [x.key, x.inputKg])).toEqual([['A', 14000], ['B', 2000]]);
    // input-weighted target for a mixed group: (10000×85 + 4000×95) / 14000
    expect(sh.rows[0].targetPct).toBeCloseTo((10000 * 85 + 4000 * 95) / 14000, 5);
    const dy = yieldReport(logs, 'DAY', { machines, stages });
    expect(dy.rows.map((x) => [x.key, x.inputKg])).toEqual([['2026-12-20', 10000], ['2026-12-21', 6000]]);
    for (const rep of [st, sh, dy]) {
      expect(rep.total.inputKg).toBe(16000);
      expect(rep.total.outputKg).toBe(13700);
      expect(rep.total.yieldPct).toBeCloseTo((13700 / 16000) * 100, 5);
      expect(rep.total.logs).toBe(3);
    }
  });

  it('empty input gives no rows and a null-yield total', () => {
    const r = yieldReport([], 'MACHINE', { machines, stages });
    expect(r.rows).toEqual([]);
    expect(r.total.yieldPct).toBeNull();
  });
});

describe('S-A1 purchase register', () => {
  it('TC-SA1-01 weighted average ₹31.87/kg (563,275 ÷ 17,675)', () => {
    expect(weightedAvgRate([{ kg: 7675, rate: 33 }, { kg: 10000, rate: 31 }])).toBe(31.87);
    const g = gradeSummary([
      { itemId: 'PET_BALES', gradeId: 'CLEAR', kg: 7675, rate: 33, registered: true },
      { itemId: 'PET_BALES', gradeId: 'CLEAR', kg: 10000, rate: 31, registered: false },
      { itemId: 'PET_BALES', gradeId: 'GREEN', kg: 1000, rate: 24, registered: false },
    ]);
    const clear = g.find((x) => x.gradeId === 'CLEAR')!;
    expect(clear.kg).toBe(17675);
    expect(clear.value).toBe(563275);
    expect(clear.avgRate).toBe(31.87);
    expect(clear.registeredKg).toBe(7675);
    expect(clear.unregisteredKg).toBe(10000);
    expect(g).toHaveLength(2);
  });

  it('weighted average of nothing is null', () => {
    expect(weightedAvgRate([])).toBeNull();
  });

  it('TC-SA1-02 registered vs unregistered buckets add up to the grand total', () => {
    const bills = [
      { registered: true, kg: 7675, taxable: 253275, total: 265938.75 },
      { registered: false, kg: 10000, taxable: 310000, total: 310000 },
      { registered: true, kg: 500, taxable: 16000, total: 16800 },
    ];
    const s = registrationSplit(bills);
    expect(s.registered).toEqual({ count: 2, kg: 8175, taxable: 269275, total: 282738.75 });
    expect(s.unregistered).toEqual({ count: 1, kg: 10000, taxable: 310000, total: 310000 });
    expect(s.registered.total + s.unregistered.total).toBeCloseTo(s.grand.total, 6);
    expect(s.registered.kg + s.unregistered.kg).toBe(s.grand.kg);
    expect(s.grand.count).toBe(3);
  });
});

describe('S-A2 sales totals', () => {
  it('sums taxable, CGST, SGST, IGST and total', () => {
    const t = salesTotals([
      { taxable: 100000, cgst: 9000, sgst: 9000, igst: 0, total: 118000 },
      { taxable: 50000, cgst: 0, sgst: 0, igst: 9000, total: 59000 },
    ]);
    expect(t).toEqual({ count: 2, taxable: 150000, cgst: 9000, sgst: 9000, igst: 9000, total: 177000 });
  });
});

describe('S-A3 downtimePivot', () => {
  it('TC-SA3-01 machine × reason minutes with row/column totals and % of grand total', () => {
    const p = downtimePivot([
      { machineId: 'M1', machineName: 'Wash Line 1', reason: 'Screen choke', minutes: 30 },
      { machineId: 'M1', machineName: 'Wash Line 1', reason: 'Power cut', minutes: 60 },
      { machineId: 'M1', machineName: 'Wash Line 1', reason: 'Screen choke', minutes: 10 },
      { machineId: 'M2', machineName: 'Wash Line 2', reason: 'Power cut', minutes: 100 },
    ]);
    expect(p.grandTotal).toBe(200);
    expect(p.reasons.map((r) => [r.reason, r.total, r.pct])).toEqual([
      ['Screen choke', 40, 20],
      ['Power cut', 160, 80],
    ]);
    // machines sorted by total desc
    expect(p.machines.map((m) => [m.id, m.total, m.pct])).toEqual([['M1', 100, 50], ['M2', 100, 50]].sort((a, b) => (b[1] as number) - (a[1] as number)));
    const m1 = p.machines.find((m) => m.id === 'M1')!;
    expect(m1.cells['Screen choke']).toBe(40);
    expect(m1.cells['Power cut']).toBe(60);
    const m2 = p.machines.find((m) => m.id === 'M2')!;
    expect(m2.cells['Screen choke'] ?? 0).toBe(0);
    expect(p.isEmpty).toBe(false);
  });

  it('TC-SA3-02 no downtime in the range → an empty pivot', () => {
    const p = downtimePivot([]);
    expect(p.isEmpty).toBe(true);
    expect(p.machines).toEqual([]);
    expect(p.reasons).toEqual([]);
    expect(p.grandTotal).toBe(0);
    expect(downtimePivot([{ machineId: 'M1', machineName: 'x', reason: 'Other', minutes: 0 }]).isEmpty).toBe(true);
  });
});

describe('report helpers', () => {
  it('date-range presets relative to today', () => {
    expect(rangeForPreset('7D', '2026-12-23')).toEqual({ from: '2026-12-17', to: '2026-12-23' });
    expect(rangeForPreset('30D', '2026-12-23')).toEqual({ from: '2026-11-24', to: '2026-12-23' });
    expect(rangeForPreset('MTD', '2026-12-23')).toEqual({ from: '2026-12-01', to: '2026-12-23' });
    expect(rangeForPreset('FY', '2026-12-23')).toEqual({ from: '2026-04-01', to: '2026-12-23' });
    expect(rangeForPreset('FY', '2027-02-10')).toEqual({ from: '2026-04-01', to: '2027-02-10' });
  });

  it('toCsv escapes commas and quotes', () => {
    expect(toCsv(['A', 'B'], [['x,y', 'he said "hi"'], [1, null]])).toBe('A,B\n"x,y","he said ""hi"""\n1,\n');
  });
});
