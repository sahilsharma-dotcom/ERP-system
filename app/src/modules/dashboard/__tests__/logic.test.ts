import { describe, expect, it } from 'vitest';
import type { DowntimeReason, ShiftLog, WasteLine } from '@/types';
import {
  chainTarget, dailyYieldSeries, delta, downtimeByReason, kpis, lineRows, logsInPeriod, periodRange, previousPeriod, sortByGap,
  stageChain, worstStage, type StageMeta,
} from '../logic';

const NOW = new Date('2026-12-23T10:00:00+05:30');

let seq = 0;
function log(p: Partial<ShiftLog> & { stage: string; inKg: number; outKg: number; waste?: WasteLine[] }): ShiftLog {
  seq += 1;
  return {
    id: `sl-${seq}`, plant: 'PLX', date: p.date ?? '2026-12-23', shift: p.shift ?? 'A', machineId: p.machineId ?? `M-${p.stage}`, stage: p.stage,
    input: { itemId: 'X', zoneId: 'PLX-WIP', kg: p.inKg }, output: { itemId: 'Y', kg: p.outKg }, waste: p.waste ?? [], downtime: p.downtime ?? [],
    yieldPct: p.yieldPct ?? Math.round((p.outKg / p.inKg) * 10000) / 100, unaccountedKg: 0, supervisor: p.supervisor ?? 'Vikram Rawat', createdAt: NOW.toISOString(),
  };
}

const PLX: StageMeta[] = [
  { id: 'BALE_OPENING', name: 'Bale Opening', order: 1, isFirst: true },
  { id: 'SORTING', name: 'Sorting', order: 2 },
  { id: 'HOT_WASH', name: 'Hot Wash', order: 4 },
  { id: 'FIBRE_SPINNING', name: 'Fibre Spinning', order: 6, isFinal: true },
  { id: 'EXTRUSION', name: 'Extrusion', order: 7, isFinal: true },
];

describe('E5 shared calculations', () => {
  it('TC-E5-01 kpis: input, output, yield, process loss and scrap', () => {
    const logs = [
      log({ stage: 'BALE_OPENING', inKg: 100_000, outKg: 97_000, waste: [{ type: 'SELLABLE', itemId: 'S', kg: 3_000 }] }),
      log({ stage: 'HOT_WASH', inKg: 97_000, outKg: 88_000, waste: [{ type: 'SELLABLE', itemId: 'S', kg: 5_000 }, { type: 'REUSABLE', itemId: 'R', kg: 2_000 }, { type: 'DISPOSAL', kg: 2_000 }] }),
      log({ stage: 'FIBRE_SPINNING', inKg: 60_000, outKg: 55_000 }),
      log({ stage: 'EXTRUSION', inKg: 28_000, outKg: 25_000 }),
    ];
    const k = kpis(logs, PLX);
    expect(k.inputMt).toBe(100);
    expect(k.outputMt).toBe(80);
    expect(k.yieldPct).toBe(80.0);
    expect(k.processLossPct).toBe(10.0);
    expect(k.scrapMt).toBe(8);
    expect(k.reusableMt).toBe(2);
  });

  it('TC-E5-02 kpis([]) is all null', () => {
    const k = kpis([], PLX);
    expect([k.inputMt, k.outputMt, k.yieldPct, k.processLossPct, k.scrapMt]).toEqual([null, null, null, null, null]);
    expect(k.logCount).toBe(0);
  });

  it('TC-E5-02 boundary: logs but no final stage → output and yield null, not 0', () => {
    const k = kpis([log({ stage: 'BALE_OPENING', inKg: 1000, outKg: 990 })], PLX);
    expect(k.inputMt).toBe(1);
    expect(k.outputMt).toBeNull();
    expect(k.yieldPct).toBeNull();
  });

  it('TC-E5-03 periodRange SHIFT / TODAY / MTD', () => {
    const s = periodRange('SHIFT', NOW);
    expect(s.start.toISOString()).toBe(new Date('2026-12-23T06:00:00+05:30').toISOString());
    expect(s.end.toISOString()).toBe(new Date('2026-12-23T14:00:00+05:30').toISOString());
    expect(s.shift).toBe('A');
    const t = periodRange('TODAY', NOW);
    expect(t.start.toISOString()).toBe(new Date('2026-12-23T00:00:00+05:30').toISOString());
    expect(t.end.getTime()).toBe(NOW.getTime());
    const m = periodRange('MTD', NOW);
    expect(m.start.toISOString()).toBe(new Date('2026-12-01T00:00:00+05:30').toISOString());
    expect(m.end.getTime()).toBe(NOW.getTime());
    expect([m.from, m.to]).toEqual(['2026-12-01', '2026-12-23']);
  });

  it('TC-E5-03 boundary: 05:59 belongs to shift C of the previous day, 06:00 to shift A', () => {
    const c = periodRange('SHIFT', new Date('2026-12-23T05:59:00+05:30'));
    expect([c.shift, c.shiftDate]).toEqual(['C', '2026-12-22']);
    const a = periodRange('SHIFT', new Date('2026-12-23T06:00:00+05:30'));
    expect([a.shift, a.shiftDate]).toEqual(['A', '2026-12-23']);
  });

  it('TC-E5-04 previousPeriod for SHIFT A / TODAY / MTD', () => {
    const ps = previousPeriod(periodRange('SHIFT', NOW));
    expect([ps.shift, ps.shiftDate]).toEqual(['C', '2026-12-22']);
    const pt = previousPeriod(periodRange('TODAY', NOW));
    expect([pt.from, pt.to]).toEqual(['2026-12-22', '2026-12-22']);
    const pm = previousPeriod(periodRange('MTD', NOW));
    expect([pm.from, pm.to]).toEqual(['2026-11-01', '2026-11-23']);
  });

  it('TC-E5-04 boundary: MTD on 31-Mar compares with 01–28 Feb; shift B → shift A same day', () => {
    const pm = previousPeriod(periodRange('MTD', new Date('2027-03-31T10:00:00+05:30')));
    expect([pm.from, pm.to]).toEqual(['2027-02-01', '2027-02-28']);
    const pj = previousPeriod(periodRange('MTD', new Date('2027-01-15T10:00:00+05:30')));
    expect([pj.from, pj.to]).toEqual(['2026-12-01', '2026-12-15']);
    const pb = previousPeriod(periodRange('SHIFT', new Date('2026-12-23T15:00:00+05:30')));
    expect([pb.shift, pb.shiftDate]).toEqual(['A', '2026-12-23']);
  });

  it('logsInPeriod filters by shift date and shift', () => {
    const logs = [log({ stage: 'S', inKg: 1, outKg: 1, date: '2026-12-22', shift: 'C' }), log({ stage: 'S', inKg: 1, outKg: 1, date: '2026-12-23', shift: 'A' }), log({ stage: 'S', inKg: 1, outKg: 1, date: '2026-11-30' })];
    expect(logsInPeriod(logs, periodRange('SHIFT', NOW))).toHaveLength(1);
    expect(logsInPeriod(logs, periodRange('TODAY', NOW))).toHaveLength(1);
    expect(logsInPeriod(logs, periodRange('MTD', NOW))).toHaveLength(2);
    expect(logsInPeriod(logs, previousPeriod(periodRange('SHIFT', NOW)))).toHaveLength(1);
  });

  it('delta is null when a side is missing', () => {
    expect(delta(80, 82)).toBe(-2);
    expect(delta(null, 82)).toBeNull();
    expect(delta(10, null)).toBeNull();
  });
});

const CHAIN: StageMeta[] = [
  { id: 'SORTING', name: 'Sorting', order: 2, isFirst: true },
  { id: 'GRINDING', name: 'Grinding', order: 3 },
  { id: 'HOT_WASH', name: 'Hot Wash', order: 4 },
  { id: 'DRYING', name: 'Drying', order: 5 },
  { id: 'FIBRE_SPINNING', name: 'Fibre Spinning', order: 6, isFinal: true },
];
const chainLogs = () => [
  log({ stage: 'SORTING', inKg: 100_000, outKg: 96_000 }),
  log({ stage: 'GRINDING', inKg: 96_000, outKg: 95_000 }),
  log({ stage: 'HOT_WASH', inKg: 95_000, outKg: 84_000 }),
  log({ stage: 'DRYING', inKg: 84_000, outKg: 83_000 }),
  log({ stage: 'FIBRE_SPINNING', inKg: 83_000, outKg: 80_000 }),
];

describe('S-51 yield chain', () => {
  it('TC-S51-01 stageChain yields and losses', () => {
    const c = stageChain(chainLogs(), CHAIN);
    expect(c.map((n) => n.outputMt)).toEqual([100, 96, 95, 84, 83, 80]);
    expect(c.slice(1).map((n) => n.yieldPct)).toEqual([96.0, 99.0, 88.4, 98.8, 96.4]);
    expect(c.slice(1).map((n) => n.lossMt)).toEqual([4, 1, 11, 1, 3]);
  });

  it('TC-S51-02 worstStage: Hot Wash is the only negative gap', () => {
    const targets = { SORTING: 95, GRINDING: 95, HOT_WASH: 90, DRYING: 95, FIBRE_SPINNING: 95 };
    const w = worstStage(stageChain(chainLogs(), CHAIN), targets);
    expect(w.worst).toBe('HOT_WASH');
    expect(w.gaps).toEqual({ SORTING: 1.0, GRINDING: 4.0, HOT_WASH: -1.6, DRYING: 3.8, FIBRE_SPINNING: 1.4 });
    expect(Object.values(w.gaps).filter((g) => g < 0)).toEqual([-1.6]);
  });

  it('TC-S51-06 a stage with no logs is "No data" and the other stages keep their own math', () => {
    const logs = chainLogs().filter((l) => l.stage !== 'GRINDING');
    const c = stageChain(logs, CHAIN);
    const g = c.find((n) => n.key === 'GRINDING')!;
    expect(g.hasData).toBe(false);
    expect([g.outputMt, g.yieldPct, g.lossMt]).toEqual([null, null, null]);
    const hw = c.find((n) => n.key === 'HOT_WASH')!;
    expect(hw.yieldPct).toBe(88.4); // 84 / 95, its own input
    expect(c.find((n) => n.key === 'DRYING')!.yieldPct).toBe(98.8);
    expect(worstStage(c, { HOT_WASH: 90, SORTING: 95, DRYING: 95, FIBRE_SPINNING: 95 }).gaps.GRINDING).toBeUndefined();
  });

  it('merges several final stages into one node and multiplies the chain target', () => {
    const c = stageChain([log({ stage: 'BALE_OPENING', inKg: 1000, outKg: 1000 }), log({ stage: 'FIBRE_SPINNING', inKg: 500, outKg: 480 }), log({ stage: 'EXTRUSION', inKg: 500, outKg: 470 })], PLX);
    const last = c[c.length - 1];
    expect(last.key).toBe('FIBRE_SPINNING+EXTRUSION');
    expect(last.outputMt).toBe(0.95);
    expect(chainTarget(PLX, { BALE_OPENING: 100, SORTING: 90, HOT_WASH: 90, FIBRE_SPINNING: 96, EXTRUSION: 94 })).toBe(77.0);
  });
});

describe('S-52 trend', () => {
  it('TC-S52-01 dailyYieldSeries: one series per machine, 30 points, null for a day without logs', () => {
    const machines = [
      { id: 'HW-01', name: 'Wash Line 1', stage: 'HOT_WASH', targetYield: 85 },
      { id: 'HW-02', name: 'Wash Line 2', stage: 'HOT_WASH', targetYield: 85 },
      { id: 'DR-01', name: 'Dryer 1', stage: 'DRYING', targetYield: 98.5 },
    ];
    const logs = [
      log({ stage: 'HOT_WASH', machineId: 'HW-01', date: '2026-12-23', shift: 'A', inKg: 1000, outKg: 850 }),
      log({ stage: 'HOT_WASH', machineId: 'HW-01', date: '2026-12-23', shift: 'B', inKg: 1000, outKg: 870 }),
      log({ stage: 'HOT_WASH', machineId: 'HW-02', date: '2026-11-24', inKg: 1000, outKg: 810 }),
      log({ stage: 'HOT_WASH', machineId: 'HW-02', date: '2026-11-23', inKg: 1000, outKg: 800 }), // outside the window
    ];
    const s = dailyYieldSeries(logs, machines, 'HOT_WASH', 30, '2026-12-23');
    expect(s.dates).toHaveLength(30);
    expect(s.dates[0]).toBe('2026-11-24');
    expect(s.series.map((x) => x.machineId)).toEqual(['HW-01', 'HW-02']);
    expect(s.series.every((x) => x.points.length === 30)).toBe(true);
    expect(s.series[0].points[29]).toBe(86);
    expect(s.series[0].points[0]).toBeNull();
    expect(s.series[1].points[0]).toBe(81);
    expect(s.series[1].points.filter((p) => p === 0)).toHaveLength(0);
  });
});

describe('S-53 line table', () => {
  it('TC-S53-02 sortByGap: worst first', () => {
    expect(sortByGap([{ gap: 1.0 }, { gap: -4.3 }, { gap: -0.5 }]).map((r) => r.gap)).toEqual([-4.3, -0.5, 1.0]);
  });

  it('TC-S53-03 / 04 lineRows: not-logged rows last, downtime summed', () => {
    const machines = [
      { id: 'A', name: 'Wash Line 1', stage: 'HOT_WASH', targetYield: 85 },
      { id: 'B', name: 'Wash Line 2', stage: 'HOT_WASH', targetYield: 85 },
      { id: 'C', name: 'Dryer 1', stage: 'DRYING', targetYield: 98.5 },
    ];
    const logs = [
      log({ stage: 'HOT_WASH', machineId: 'A', inKg: 1000, outKg: 860, downtime: [{ minutes: 30, reason: 'Power cut' }, { minutes: 15, reason: 'Changeover' }] }),
      log({ stage: 'HOT_WASH', machineId: 'B', inKg: 12400, outKg: 10250, yieldPct: 82.66 }),
      log({ stage: 'HOT_WASH', machineId: 'C', inKg: 1000, outKg: 900, date: '2026-12-22' }),
    ];
    const rows = lineRows(logs, machines, CHAIN, '2026-12-23', 'A');
    expect(rows.map((r) => r.machineId)).toEqual(['B', 'A', 'C']);
    expect(rows[0].gap).toBe(-2.3);
    expect(rows[1].downtimeMin).toBe(45);
    expect(rows[2].logged).toBe(false);
  });
});

describe('S-55 downtime', () => {
  it('TC-S55-01 downtimeByReason: last 7 days, summed per reason, sorted descending', () => {
    const r = (date: string, reason: DowntimeReason, minutes: number, stage = 'HOT_WASH') => ({ date, reason, minutes, stage });
    const rows = [
      r('2026-12-23', 'Screen choke', 45), r('2026-12-20', 'Screen choke', 60), r('2026-12-17', 'Power cut', 90),
      r('2026-12-16', 'Power cut', 500), // 8 days back → excluded
      r('2026-12-18', 'Changeover', 30, 'DRYING'),
    ];
    expect(downtimeByReason(rows, '2026-12-23')).toEqual([
      { reason: 'Screen choke', minutes: 105, events: 2 },
      { reason: 'Power cut', minutes: 90, events: 1 },
      { reason: 'Changeover', minutes: 30, events: 1 },
    ]);
    expect(downtimeByReason(rows, '2026-12-23', 7, 'DRYING')).toEqual([{ reason: 'Changeover', minutes: 30, events: 1 }]);
    expect(downtimeByReason([], '2026-12-23')).toEqual([]);
  });
});
