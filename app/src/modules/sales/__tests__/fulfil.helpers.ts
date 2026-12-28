/** Test helpers for the fulfilment stories (S-73..S-76). */
import { api } from '@/api';
import { postStockMovement } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { getDb, newId, transact } from '@/store/db';
import { asRole } from '@/test/helpers';
import type { Lot, PlantCode, QcStatus } from '@/types';

export const VEHICLE = { vehicleNo: 'UK06AB1234', driverName: 'Ramesh Kumar', driverMobile: '9876543210' };

/** A QC-decided lot with stock in the FG Godown. */
export function addFgLot(opts: { itemId?: string; gradeId?: string; qty: number; producedAt: string; qc?: QcStatus; reservedFor?: string; plant?: PlantCode }): Lot {
  const plant = opts.plant ?? 'PLX';
  const itemId = opts.itemId ?? 'RPSF';
  return transact((db) => {
    const lot: Lot = {
      id: newId('lot'), plant, lotNo: docNumber.next(plant, 'LOT', new Date(opts.producedAt)), itemId, gradeId: opts.gradeId, qty: opts.qty,
      zoneId: `${plant}-FG_GODOWN`, source: 'SHIFT_LOG', sourceId: 'test', producedAt: opts.producedAt, qcStatus: opts.qc ?? 'PASSED',
      blocked: opts.qc === 'HOLD', reservedFor: opts.reservedFor, qcHistory: [],
    };
    db.lots[lot.id] = lot;
    postStockMovement({ plant, itemId, gradeId: opts.gradeId, zoneId: lot.zoneId, lotId: lot.id, qty: opts.qty, uom: db.items[itemId].uom, refType: 'OPENING', refId: lot.id, reservedFor: opts.reservedFor, at: opts.producedAt });
    return lot;
  });
}

/** A confirmed SO (rate at list → no approval). */
export async function confirmedSO(qty = 12000, customerId = 'C-01', rate = 98, gradeId = 'SOLID_BLACK') {
  asRole('SD');
  return api.sales.createOrder({ customerId, lines: [{ itemId: 'RPSF', gradeId, qty, rate }] });
}

/** Dispatch `qty` of the SO's first line using the FIFO suggestion. */
export async function dispatchFifo(soId: string, qty: number, extra: Partial<Parameters<typeof api.sales.createDispatch>[0]> = {}) {
  const plan = await api.sales.pickPlan(soId);
  const line = plan.lines[0];
  const { suggestFIFO } = await import('../fulfil.logic');
  const picks = suggestFIFO(line.lots, qty).map((p) => ({ soLineId: line.lineId, lotId: p.lotId, qty: p.qty }));
  return api.sales.createDispatch({ soId, picks, ...VEHICLE, ...extra });
}

/** What the gate does on Mark OUT (S-81): close the pass and emit gate.out. */
export function gateOut(gatePassId: string) {
  transact((db) => {
    const gp = db.gatePasses[gatePassId];
    gp.status = 'CLOSED';
    gp.outAt = new Date().toISOString();
    emit('gate.out', { gatePassId });
  });
}

export const fgBalance = (gradeId = 'SOLID_BLACK') =>
  Object.values(getDb().stockMovements).filter((m) => m.zoneId === 'PLX-FG_GODOWN' && m.gradeId === gradeId).reduce((s, m) => s + m.qty, 0);
