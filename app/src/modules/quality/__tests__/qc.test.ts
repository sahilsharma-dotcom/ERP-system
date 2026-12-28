import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { getStock, listMovements, postStockMovement } from '@/lib/stock';
import { ValidationError } from '@/lib/errors';
import { transact } from '@/store';
import { STANDARD, seedBales } from '@/modules/production/__tests__/testData';

/** A fibre (FG) lot in WIP, produced by Fibre Spinning Line 1 from flakes. */
async function fibreLot() {
  const flakeLog = await api.production.submit(STANDARD);
  asRole('QC');
  await api.quality.decide(flakeLog.lotId!, 'PASS', '');
  asRole('SS');
  const log = await api.production.submit({
    date: '2026-12-23', shift: 'A', machineId: 'PLX-FS-01',
    input: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', kg: 5000 },
    output: { itemId: 'RPSF', gradeId: 'SOLID_WHITE', kg: 4800 },
    waste: [{ type: 'SELLABLE', itemId: 'SCRAP_FIBRE_WASTE', kg: 200 }], downtime: [],
  });
  asRole('QC');
  return log.lotId!;
}

async function flakeLot(shift: 'A' | 'B' | 'C' = 'A') {
  asRole('SS');
  const log = await api.production.submit({ ...STANDARD, shift });
  asRole('QC');
  return log.lotId!;
}

describe('S-30 QC on lots', () => {
  beforeEach(() => seedBales());

  it('TC-S30-02 PASS needs no remarks; inspector and timestamp stored', async () => {
    const id = await flakeLot();
    const lot = await api.quality.decide(id, 'PASS', '');
    expect(lot.qcStatus).toBe('PASSED');
    expect(lot.qcHistory[0]).toMatchObject({ decision: 'PASS', inspector: 'Pooja Joshi', at: new Date().toISOString() });
  });

  it('TC-S30-03 FAIL or HOLD without remark is a validation error', async () => {
    const id = await flakeLot();
    await expect(api.quality.decide(id, 'FAIL', '', 'REWORK')).rejects.toBeInstanceOf(ValidationError);
    await expect(api.quality.decide(id, 'HOLD', '  ')).rejects.toBeInstanceOf(ValidationError);
  });

  it('TC-S30-04 PASS on a finished good moves it WIP → FG Godown with QC movements', async () => {
    const id = await fibreLot();
    const lot = await api.quality.decide(id, 'PASS', '');
    expect(lot.qcStatus).toBe('PASSED');
    expect(lot.zoneId).toBe('PLX-FG_GODOWN');
    expect(getStock({ lotId: id, zoneId: 'PLX-WIP' })).toBe(0);
    expect(getStock({ lotId: id, zoneId: 'PLX-FG_GODOWN' })).toBe(4800);
    const qc = listMovements({ lotId: id }).filter((m) => m.refType === 'QC');
    expect(qc.map((m) => m.qty).sort((a, b) => a - b)).toEqual([-4800, 4800]);
  });

  it('TC-S30-05 PASS on a WIP-only item lot does not move zones', async () => {
    const id = await flakeLot();
    const lot = await api.quality.decide(id, 'PASS', '');
    expect(lot.zoneId).toBe('PLX-WIP');
    expect(listMovements({ lotId: id }).filter((m) => m.refType === 'QC')).toHaveLength(0);
  });

  it('TC-S30-06 a held lot cannot be moved out', async () => {
    const id = await flakeLot();
    await api.quality.decide(id, 'HOLD', 'Moisture high');
    expect(() => transact(() => postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: id, qty: -100, uom: 'kg', refType: 'DISPATCH', refId: 'x' })))
      .toThrow(expect.objectContaining({ code: 'LOT_BLOCKED' }));
  });

  it('TC-S30-07 available stock excludes a held lot', async () => {
    const id = await flakeLot();
    transact(() => postStockMovement({ itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zoneId: 'PLX-WIP', lotId: id, qty: -8250, uom: 'kg', refType: 'MI', refId: 'x' }));
    await api.quality.decide(id, 'HOLD', 'Check IV');
    expect(getStock({ itemId: 'PET_FLAKES', zoneId: 'PLX-WIP' })).toBe(2000);
    expect(getStock({ itemId: 'PET_FLAKES', zoneId: 'PLX-WIP', available: true })).toBe(0);
  });

  it('TC-S30-08 FAIL with REWORK keeps the lot in WIP flagged rework', async () => {
    const id = await flakeLot();
    const lot = await api.quality.decide(id, 'FAIL', 'Black specks', 'REWORK');
    expect(lot).toMatchObject({ qcStatus: 'FAILED', rework: true, zoneId: 'PLX-WIP' });
    expect(getStock({ lotId: id, zoneId: 'PLX-WIP' })).toBe(10250);
  });

  it('TC-S30-09 FAIL with SCRAP moves the qty to the Scrap Yard as scrap', async () => {
    const id = await flakeLot();
    const lot = await api.quality.decide(id, 'FAIL', 'Contaminated', 'SCRAP');
    expect(lot.qcStatus).toBe('FAILED');
    expect(getStock({ lotId: id })).toBe(0);
    expect(getStock({ itemId: 'SCRAP_REJECTS', zoneId: 'PLX-SCRAP_YARD' })).toBe(10250);
  });

  it('TC-S30-10 HOLD → PASS lifts the block; history has 2 entries', async () => {
    const id = await flakeLot();
    await api.quality.decide(id, 'HOLD', 'Wait for lab');
    const lot = await api.quality.decide(id, 'PASS', '');
    expect(lot).toMatchObject({ qcStatus: 'PASSED', blocked: false });
    expect(lot.qcHistory).toHaveLength(2);
  });

  it('TC-S30-11 PASS → HOLD throws', async () => {
    const id = await flakeLot();
    await api.quality.decide(id, 'PASS', '');
    await expect(api.quality.decide(id, 'HOLD', 'oops')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });

  it('queue is oldest first and only QC / PH may decide', async () => {
    const a = await flakeLot('A');
    const b = await flakeLot('B');
    expect((await api.quality.queue()).map((l) => l.id)).toEqual([a, b]);
    expect(await api.quality.pendingCount()).toBe(2);
    asRole('SS');
    await expect(api.quality.decide(a, 'PASS', '')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
