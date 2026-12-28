import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { getStock, listMovements, postStockMovement } from '@/lib/stock';
import { ForbiddenError, ValidationError } from '@/lib/errors';
import { transact } from '@/store';
import { on } from '@/lib/events';
import { STANDARD, seedBales } from './testData';

const flakes = () => getStock({ itemId: 'PET_FLAKES', zoneId: 'PLX-WIP' });

describe('S-20 machine master', () => {
  it('TC-S20-06 updateMachine as a non-PH role is forbidden', async () => {
    asRole('SS');
    await expect(api.machines.update('PLX-HW-02', { targetYield: 86 })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('TC-S20-05 updateMachine rejects bad targets', async () => {
    for (const t of [101, -1, 85.555]) await expect(api.machines.update('PLX-HW-02', { targetYield: t })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.machines.update('PLX-HW-02', { targetYield: 86, status: 'IDLE' })).resolves.toMatchObject({ targetYield: 86, status: 'IDLE' });
  });
  it('TC-S20-07 seed targets are realistic', async () => {
    const ms = await api.machines.list();
    const hw = ms.filter((m) => m.stage === 'HOT_WASH');
    const fs = ms.filter((m) => m.stage === 'FIBRE_SPINNING');
    expect(hw.length).toBeGreaterThan(0);
    expect(fs.length).toBeGreaterThan(0);
    hw.forEach((m) => { expect(m.targetYield).toBeGreaterThanOrEqual(83); expect(m.targetYield).toBeLessThanOrEqual(87); });
    fs.forEach((m) => { expect(m.targetYield).toBeGreaterThanOrEqual(95); expect(m.targetYield).toBeLessThanOrEqual(97); });
    expect(ms.every((m) => m.plant === 'PLX')).toBe(true);
  });
});

describe('S-21 posting a shift log', () => {
  beforeEach(() => seedBales());

  it('TC-S21-18 posts input, output lot, sellable + reusable waste; nothing for disposal', async () => {
    const log = await api.production.submit(STANDARD);
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD' })).toBe(90000 - 12400);
    const lot = await api.production.lot(log.lotId!);
    expect(lot.lotNo).toBe('PLX/LOT/26-27/0001');
    expect(lot.qcStatus).toBe('PENDING');
    expect(lot.zoneId).toBe('PLX-WIP');
    expect(getStock({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: lot.id })).toBe(10250);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: 'PLX-SCRAP_YARD' })).toBe(1100);
    expect(getStock({ itemId: 'REUSABLE_PET', zoneId: 'PLX-WIP' })).toBe(300);
    const mine = listMovements().filter((m) => m.refId === log.id);
    expect(mine).toHaveLength(4); // no disposal movement
    expect(log.yieldPct).toBe(82.66);
    expect(log.unaccountedKg).toBe(0);
  });

  it('TC-S21-19 every movement has refType SHIFT_LOG and refId = log id', async () => {
    const log = await api.production.submit(STANDARD);
    const mine = listMovements().filter((m) => m.refType === 'SHIFT_LOG');
    expect(mine.length).toBe(4);
    expect(mine.every((m) => m.refId === log.id)).toBe(true);
  });

  it('TC-S21-20 input above stock throws InsufficientStockError and posts nothing', async () => {
    const before = listMovements().length;
    await expect(api.production.submit({ ...STANDARD, input: { ...STANDARD.input, kg: 95000 }, output: { ...STANDARD.output, kg: 80000 }, waste: [], remark: 'big run' }))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(listMovements().length).toBe(before);
    expect(await api.production.list()).toHaveLength(0);
  });

  it('TC-S21-21 the same machine/date/shift twice throws DuplicateShiftLogError', async () => {
    await api.production.submit(STANDARD);
    await expect(api.production.submit(STANDARD)).rejects.toMatchObject({ code: 'DUPLICATE_SHIFT_LOG' });
  });

  it('TC-S21-22 the same machine and date in shift B is allowed', async () => {
    await api.production.submit(STANDARD);
    await expect(api.production.submit({ ...STANDARD, shift: 'B' })).resolves.toMatchObject({ shift: 'B' });
  });

  it('TC-S21-23 editing while QC pending reverses and reposts', async () => {
    const log = await api.production.submit(STANDARD);
    const edited = await api.production.update(log.id, { ...STANDARD, output: { ...STANDARD.output, kg: 10000 }, waste: [...STANDARD.waste, { type: 'DISPOSAL', kg: 250 }] });
    expect(flakes()).toBe(10000);
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD' })).toBe(90000 - 12400);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: 'PLX-SCRAP_YARD' })).toBe(1100);
    expect(edited.lotId).toBe(log.lotId);
    expect((await api.production.lot(log.lotId!)).qty).toBe(10000);
    // editing twice still nets correctly
    await api.production.update(log.id, { ...STANDARD, output: { ...STANDARD.output, kg: 10100 }, waste: [...STANDARD.waste, { type: 'DISPOSAL', kg: 150 }] });
    expect(flakes()).toBe(10100);
    expect(getStock({ itemId: 'PET_BALES', zoneId: 'PLX-BALE_YARD' })).toBe(90000 - 12400);
  });

  it('TC-S21-24 editing after the lot was QC-passed throws ShiftLogLockedError', async () => {
    const log = await api.production.submit(STANDARD);
    asRole('QC');
    await api.quality.decide(log.lotId!, 'PASS', '');
    asRole('SS');
    await expect(api.production.update(log.id, { ...STANDARD, output: { ...STANDARD.output, kg: 10000 } })).rejects.toMatchObject({ code: 'SHIFT_LOG_LOCKED' });
  });

  it('TC-S21-25 GS is forbidden; SS and PH are allowed', async () => {
    asRole('GS');
    await expect(api.production.submit(STANDARD)).rejects.toBeInstanceOf(ForbiddenError);
    asRole('SS');
    await expect(api.production.submit(STANDARD)).resolves.toMatchObject({ supervisor: 'Vikram Rawat' });
    asRole('PH');
    await expect(api.production.submit({ ...STANDARD, shift: 'B' })).resolves.toBeTruthy();
  });

  it('validates remark when unaccounted > 2% and emits shiftLog.posted', async () => {
    const seen: string[] = [];
    const off = on('shiftLog.posted', ({ shiftLogId }) => seen.push(shiftLogId));
    const short = { ...STANDARD, waste: [{ type: 'SELLABLE' as const, itemId: 'SCRAP_LABELS_CAPS', kg: 1800 }] };
    await expect(api.production.submit(short)).rejects.toBeInstanceOf(ValidationError);
    const log = await api.production.submit({ ...short, remark: 'Wet bales' });
    expect(log.unaccountedKg).toBe(350);
    expect(seen).toEqual([log.id]);
    off();
  });

  it('only accepts machines of the active plant and stage-config items', async () => {
    await expect(api.production.submit({ ...STANDARD, machineId: 'PLM-TL-01' })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.production.submit({ ...STANDARD, output: { itemId: 'RPSF', kg: 10250 } })).rejects.toBeInstanceOf(ValidationError);
  });

  it('form options for Wash Line 2 show stage inputs with available stock', async () => {
    const o = await api.production.formOptions('PLX-HW-02');
    const clear = o.inputs.find((x) => x.gradeId === 'CLEAR')!;
    expect(clear).toMatchObject({ itemId: 'PET_BALES', zoneName: 'Bale Yard', available: 90000 });
    expect(o.outputs.map((x) => x.gradeName)).toEqual(['Natural flakes', 'Green flakes', 'Brown flakes']);
    expect(o.waste.sellable.map((w) => w.id)).toContain('SCRAP_LABELS_CAPS');
  });
});

describe('S-22 downtime', () => {
  beforeEach(() => seedBales());
  it('TC-S22-06 downtime({from,to,machineId}) returns stored rows', async () => {
    await api.production.submit({ ...STANDARD, downtime: [{ minutes: 45, reason: 'Screen choke' }, { minutes: 20, reason: 'Other', remark: 'Belt' }] });
    await api.production.submit({ ...STANDARD, machineId: 'PLX-HW-01', input: { ...STANDARD.input, kg: 1000 }, output: { ...STANDARD.output, kg: 850 }, waste: [{ type: 'DISPOSAL', kg: 150 }], downtime: [{ minutes: 30, reason: 'Power cut' }] });
    const rows = await api.production.downtime({ from: '2026-12-23', to: '2026-12-23', machineId: 'PLX-HW-02' });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ machineId: 'PLX-HW-02', machineName: 'Wash Line 2', shift: 'A', date: '2026-12-23', minutes: 45, reason: 'Screen choke' });
    expect(await api.production.downtime({ from: '2026-12-23', to: '2026-12-23' })).toHaveLength(3);
    await expect(api.production.submit({ ...STANDARD, shift: 'C', downtime: [{ minutes: 481, reason: 'Power cut' }] })).rejects.toThrow('Downtime cannot exceed 480 min per shift');
  });
});

describe('S-23 shift-log fixture', () => {
  it('TC-S23-06 30 days × 3 shifts × every PLX machine; Wash Line 2 ≈ 4 pts under target', async () => {
    loadFixture('production');
    const logs = await api.production.list();
    const machines = await api.machines.list();
    expect(logs.length).toBe(30 * 3 * machines.length);
    const avg = (id: string) => { const xs = logs.filter((l) => l.machineId === id); return xs.reduce((s, l) => s + l.yieldPct, 0) / xs.length; };
    const hw2 = avg('PLX-HW-02');
    expect(hw2).toBeGreaterThanOrEqual(80.5);
    expect(hw2).toBeLessThanOrEqual(81.5);
    for (const m of machines.filter((x) => x.id !== 'PLX-HW-02')) expect(Math.abs(avg(m.id) - m.targetYield)).toBeLessThanOrEqual(2);
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD' })).toBe(90000);
  });

  it('list filters: belowTarget, stage, machine, date range', async () => {
    loadFixture('production');
    const below = await api.production.list({ belowTarget: true });
    expect(below.length).toBeGreaterThan(0);
    expect(below.every((r) => r.yieldPct < r.targetYield)).toBe(true);
    const f = await api.production.list({ stage: 'HOT_WASH', machineId: 'PLX-HW-02', from: '2026-12-16', to: '2026-12-22' });
    expect(f).toHaveLength(7 * 3);
  });

  it('laminators fixture has PLM shift logs', async () => {
    loadFixture('laminators', { plant: 'PLM' });
    const logs = await api.production.list();
    expect(logs.length).toBeGreaterThan(300);
    expect(logs.every((l) => l.plant === 'PLM')).toBe(true);
  });
});

describe('S-24 lots', () => {
  it('TC-S24-02 lotRemaining after 3,000 kg of a 10,250 kg lot is dispatched = 7250', async () => {
    seedBales();
    const log = await api.production.submit(STANDARD);
    transact(() => postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: log.lotId, qty: -3000, uom: 'kg', refType: 'DISPATCH', refId: 'dn_1' }));
    expect(await api.production.lotRemaining(log.lotId!)).toBe(7250);
    const lots = await api.production.lots();
    expect(lots[0]).toMatchObject({ lotNo: 'PLX/LOT/26-27/0001', remaining: 7250, machineName: 'Wash Line 2', zoneName: 'WIP Area' });
  });
});

describe('fixture size', () => {
  it('production + laminators seeds stay small (< 1 MB together)', async () => {
    const { getDb } = await import('@/store/db');
    const size = () => JSON.stringify(getDb()).length;
    const base = size();
    loadFixture('production');
    const plx = size() - base;
    loadFixture('laminators');
    const plm = size() - base;
    console.info(`[seed size] production ${(plx / 1024).toFixed(0)} KB · laminators ${(plm / 1024).toFixed(0)} KB`);
    expect(plx + plm).toBeLessThan(1024 * 1024);
  });
});

describe('production fixture flow', () => {
  it('only Bale Opening consumes bales, ≈ 50 t/day, and the Bale Yard closes at 90,000 kg', async () => {
    loadFixture('production');
    const logs = await api.production.list();
    const bales = logs.filter((l) => l.input.itemId === 'PET_BALES');
    expect(new Set(bales.map((l) => l.stage))).toEqual(new Set(['BALE_OPENING']));
    const perDay = bales.reduce((s, l) => s + l.input.kg, 0) / 30;
    expect(perDay).toBeGreaterThan(45000);
    expect(perDay).toBeLessThan(55000);
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD' })).toBe(90000);
  });
});
