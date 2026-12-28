import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '@/api';
import { getStock } from '@/lib/stock';
import { getDb, transact } from '@/store/db';
import { asRole, loadFixture } from '@/test/helpers';
import { addFgLot, confirmedSO, dispatchFifo, fgBalance, VEHICLE } from './fulfil.helpers';

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

describe('S-73 live SO status', () => {
  it('TC-S73-02 an MTS SO with stock available is READY (no production step)', async () => {
    const so = await confirmedSO(1000);
    expect(so.status).toBe('CONFIRMED');
    expect(await api.sales.orderLiveStatus(so.id)).toBe('READY');
    const big = await confirmedSO(10_000_000);
    expect(await api.sales.orderLiveStatus(big.id)).toBe('CONFIRMED');
  });
});

describe('S-74 dispatch', () => {
  it('TC-S74-01 (api) the plan lists dispatchable SOs, not ones pending approval', async () => {
    const ok = await confirmedSO(1000);
    const pending = await api.sales.createOrder({ customerId: 'C-02', lines: [{ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 100, rate: 80 }] });
    expect(pending.status).toBe('PENDING_APPROVAL');
    const plan = await api.sales.dispatchPlan();
    expect(plan.map((r) => r.soId)).toContain(ok.id);
    expect(plan.map((r) => r.soId)).not.toContain(pending.id);
    expect(plan.find((r) => r.soId === ok.id)).toMatchObject({ pending: 1000, dueDate: ok.dueDate });
  });

  it('TC-S74-02 pickableLots: only QC-passed, unheld lots not reserved for another SO', async () => {
    const at = (d: number) => `2026-11-${String(d).padStart(2, '0')}T08:00:00.000Z`;
    const grade = 'FIRE_RETARDANT';
    const passed = addFgLot({ gradeId: grade, qty: 500, producedAt: at(1) });
    const pending = addFgLot({ gradeId: grade, qty: 500, producedAt: at(2), qc: 'PENDING' });
    const hold = addFgLot({ gradeId: grade, qty: 500, producedAt: at(3), qc: 'HOLD' });
    const failed = addFgLot({ gradeId: grade, qty: 500, producedAt: at(4), qc: 'FAILED' });
    const other = addFgLot({ gradeId: grade, qty: 500, producedAt: at(5), reservedFor: 'sol_other' });
    const ids = (await api.sales.pickableLots('RPSF', grade, 'sol_mine')).map((l) => l.lotId);
    expect(ids).toContain(passed.id);
    for (const bad of [pending, hold, failed, other]) expect(ids).not.toContain(bad.id);
    expect(ids[0]).toBe(passed.id); // FIFO: oldest first
    expect((await api.sales.pickableLots('RPSF', grade, 'sol_other')).map((l) => l.lotId)).toContain(other.id);
  });

  it('TC-S74-04 picking more than the pending qty is a validation error', async () => {
    const so = await confirmedSO(1000);
    const plan = await api.sales.pickPlan(so.id);
    const lot = plan.lines[0].lots[0];
    await expect(api.sales.createDispatch({ soId: so.id, picks: [{ soLineId: plan.lines[0].lineId, lotId: lot.lotId, qty: 1001 }], ...VEHICLE }))
      .rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-S74-07 createDispatch → DN + outward gate pass, FG Godown stock goes down per lot', async () => {
    const so = await confirmedSO(12000);
    const before = fgBalance();
    const plan = await api.sales.pickPlan(so.id);
    const sug = plan.lines[0].suggestion;
    const lotBefore = Object.fromEntries(sug.map((p) => [p.lotId, getStock({ lotId: p.lotId, zoneId: 'PLX-FG_GODOWN' })]));
    const d = await dispatchFifo(so.id, 12000);
    expect(d.dnNo).toBe('PLX/DN/26-27/0001');
    const gp = getDb().gatePasses[d.gatePassId];
    expect(gp).toMatchObject({ passNo: 'PLX/GPO/26-27/0001', type: 'OUTWARD', status: 'INSIDE', refType: 'DISPATCH', refId: d.id, vehicleNo: 'UK06AB1234' });
    expect(fgBalance()).toBe(before - 12000);
    for (const p of sug) expect(getStock({ lotId: p.lotId, zoneId: 'PLX-FG_GODOWN' })).toBe(lotBefore[p.lotId] - p.qty);
    const mv = Object.values(getDb().stockMovements).filter((m) => m.refType === 'DISPATCH' && m.refId === d.id);
    expect(mv.reduce((s, m) => s + m.qty, 0)).toBe(-12000);
    expect(mv.every((m) => m.zoneId === 'PLX-FG_GODOWN' && m.refNo === d.dnNo)).toBe(true);
    expect((await api.sales.gatePasses({ type: 'OUTWARD' })).map((g) => g.id)).toEqual([gp.id]);
  });

  it('TC-S74-08 a lot put on HOLD between picking and saving → LotBlockedError, nothing posted', async () => {
    const so = await confirmedSO(1000);
    const plan = await api.sales.pickPlan(so.id);
    const lotId = plan.lines[0].suggestion[0].lotId;
    transact((db) => {
      db.lots[lotId].qcStatus = 'HOLD';
      db.lots[lotId].blocked = true;
    });
    const count = Object.keys(getDb().stockMovements).length;
    await expect(api.sales.createDispatch({ soId: so.id, picks: [{ soLineId: plan.lines[0].lineId, lotId, qty: 500 }], ...VEHICLE }))
      .rejects.toMatchObject({ code: 'LOT_BLOCKED' });
    expect(Object.keys(getDb().stockMovements).length).toBe(count);
    expect(Object.keys(getDb().dispatches)).toHaveLength(0);
    expect(Object.keys(getDb().gatePasses)).toHaveLength(0);
  });

  it('TC-S74-09 dispatching 40% → PARTLY_DISPATCHED with pending qty, the rest → DISPATCHED', async () => {
    const so = await confirmedSO(10000);
    await dispatchFifo(so.id, 4000);
    let after = await api.sales.order(so.id);
    expect(after.status).toBe('PARTLY_DISPATCHED');
    expect(after.lines[0].dispatchedQty).toBe(4000);
    expect((await api.sales.dispatchPlan()).find((r) => r.soId === so.id)!.pending).toBe(6000);
    await dispatchFifo(so.id, 6000);
    after = await api.sales.order(so.id);
    expect(after.status).toBe('DISPATCHED');
    expect((await api.sales.dispatchPlan()).find((r) => r.soId === so.id)).toBeUndefined();
  });

  it('TC-S74-10 the vehicle no. is validated with isValidVehicleNo', async () => {
    const so = await confirmedSO(1000);
    await expect(dispatchFifo(so.id, 500, { vehicleNo: 'UK-06 12' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const d = await dispatchFifo(so.id, 500, { vehicleNo: 'uk06 ab 1234' });
    expect(d.vehicleNo).toBe('UK06AB1234');
  });

  it('TC-S74-05/06 a >1% weight mismatch must be confirmed, then saving is allowed and flagged', async () => {
    const so = await confirmedSO(10000);
    await expect(dispatchFifo(so.id, 10000, { tare: 6000, gross: 16200 })).rejects.toMatchObject({ code: 'WEIGHT_MISMATCH' });
    const d = await dispatchFifo(so.id, 10000, { tare: 6000, gross: 16200, acceptWeightMismatch: true });
    expect(d).toMatchObject({ net: 10200, weightWarning: true });
    const so2 = await confirmedSO(1000);
    expect((await dispatchFifo(so2.id, 1000, { tare: 6000, gross: 7010 })).weightWarning).toBeUndefined();
  });

  it('roles: only SD / PH / WB create dispatches; gate marks OUT', async () => {
    const so = await confirmedSO(1000);
    asRole('QC');
    await expect(dispatchFifo(so.id, 500)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('SD');
    const d = await dispatchFifo(so.id, 500);
    expect((await api.sales.gatePassOutCheck(d.gatePassId)).reason).toMatch(/invoice/i);
    await api.sales.createInvoice(d.id);
    expect((await api.sales.gatePassOutCheck(d.gatePassId, 'SEAL-77')).canMarkOut).toBe(true);
    asRole('GS');
    const gp = await api.sales.markGatePassOut(d.gatePassId, { sealNo: 'SEAL-77' });
    expect(gp).toMatchObject({ status: 'CLOSED', sealNo: 'SEAL-77' });
  });
});

describe('S-74 dispatch weight check for bag items', () => {
  it('TC-S74-05 a bag dispatch converts picked nos to kg (kgPerUnit) before comparing with the weighbridge net', async () => {
    loadFixture('sales', { plant: 'PLM', role: 'SD' });
    const { priceFor } = await import('../customers.service');
    const rate = priceFor('SUGAR_BAG_50') ?? 7.1;
    const so = await api.sales.createOrder({ customerId: 'CM-03', lines: [{ itemId: 'SUGAR_BAG_50', qty: 20000, rate }] });
    expect(so.status).toBe('CONFIRMED');
    addFgLot({ plant: 'PLM', itemId: 'SUGAR_BAG_50', qty: 20000, producedAt: '2026-12-20T06:00:00.000Z' });
    // 20,000 bags × 0.075 kg = 1,500 kg on the weighbridge → within 1%, no warning.
    const d = await dispatchFifo(so.id, 20000, { tare: 6000, gross: 7505 });
    expect(d).toMatchObject({ net: 1505 });
    expect(d.weightWarning).toBeUndefined();
    const view = await api.sales.dispatchView(d.id);
    expect(view.qtyKg).toBe(1500);
  });
});
