/** Test helpers for the scrap flow (standard test values from .scratch/erp-prototype/test-cases/README.md). */
import { api } from '@/api';
import { transact } from '@/store/db';
import { istDate, now } from '@/lib/time';
import { buildDealers } from '../seed';

export const STD_SORT = { CLEAR: 8100, GREEN: 2400, BROWN: 0, MIXED: 1500, REJECTS: 250 };
/** Clear 3% + 2% + 20 kg; others 0; Rejects default 100%. Accepted: Clear 7675, Green 2400, Mixed 1500. */
export const STD_DED = { CLEAR: { moisturePct: 3, labelsPct: 2, dirtPct: 0, fixedKg: 20 } };
export const STD_RATES = { CLEAR: 33, GREEN: 24, MIXED: 16 };

/** The 15 seeded dealers only (no history, so document counters start at 0001). */
export function dealersOnly(): void {
  const n = now();
  transact((db) => buildDealers(db, { now: n, today: istDate(n), fixture: 'procurement' }));
}

export interface FlowOpts {
  dealerId?: string;
  vehicle?: string;
  gross?: number;
  tare?: number;
  sorting?: Record<string, number>;
  deductions?: Record<string, { moisturePct?: number; labelsPct?: number; dirtPct?: number; fixedKg?: number }>;
  rates?: Record<string, number>;
  remarks?: Record<string, string>;
}

export async function toAtGate(o: FlowOpts = {}) {
  const { receipt } = await api.gate.truckIn({ vehicle: o.vehicle ?? 'UK06AB1234', dealerId: o.dealerId ?? 'D-01', driverName: 'Ramesh Kumar', driverMobile: '9876543210', materialType: 'PET bales' });
  return receipt.id;
}
export async function toUnloaded(o: FlowOpts = {}) {
  const id = await toAtGate(o);
  await api.procurement.recordGross(id, o.gross ?? 18450);
  await api.procurement.markUnloaded(id);
  return id;
}
export async function toTare(o: FlowOpts = {}) {
  const id = await toUnloaded(o);
  await api.procurement.recordTare(id, o.tare ?? 6200);
  return id;
}
export async function toSorted(o: FlowOpts = {}) {
  const id = await toTare(o);
  await api.procurement.saveSorting(id, o.sorting ?? STD_SORT);
  return id;
}
export async function toDeducted(o: FlowOpts = {}) {
  const id = await toSorted(o);
  await api.procurement.saveDeductions(id, o.deductions ?? STD_DED);
  return id;
}
export async function toPending(o: FlowOpts = {}) {
  const id = await toDeducted(o);
  const ap = await api.procurement.submitRates(id, o.rates ?? STD_RATES, o.remarks);
  return { id, approvalId: ap.id };
}
export async function toApproved(o: FlowOpts = {}) {
  const p = await toPending(o);
  await api.procurement.approveScrapRate(p.approvalId);
  return p;
}
