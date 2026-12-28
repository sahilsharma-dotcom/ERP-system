/** Pure order-fulfilment rules: SO status (S-73), lot picking (S-74), mock e-invoice ids (S-75). */
import type { QcStatus, SalesOrderStatus } from '@/types';

// ───────────── S-73 status ─────────────

/** What the status of one SO line depends on. */
export interface SOLineFacts {
  qty: number;
  dispatchedQty: number;
  invoicedQty: number;
  /** Enough stock is ready (QC-passed in the FG Godown, or produced against the line) for the pending qty. */
  ready: boolean;
  /** A production order for the line is in progress. */
  inProduction: boolean;
}

/** The order of the visible lifecycle (S-73 AC1). */
export const SO_FLOW: SalesOrderStatus[] = ['PENDING_APPROVAL', 'CONFIRMED', 'IN_PRODUCTION', 'READY', 'PARTLY_DISPATCHED', 'DISPATCHED', 'INVOICED'];

const EPS = 1e-6;

/**
 * Status from the stored (approval-driven) status plus the linked documents (TC-S73-01/02).
 * DRAFT and PENDING_APPROVAL come from the approval flow; every later status is derived.
 */
export function deriveSOStatus(stored: SalesOrderStatus, lines: SOLineFacts[]): SalesOrderStatus {
  if (stored === 'DRAFT' || stored === 'PENDING_APPROVAL' || lines.length === 0) return stored;
  if (lines.every((l) => l.invoicedQty + EPS >= l.qty)) return 'INVOICED';
  if (lines.every((l) => l.dispatchedQty + EPS >= l.qty)) return 'DISPATCHED';
  if (lines.some((l) => l.dispatchedQty > EPS)) return 'PARTLY_DISPATCHED';
  if (lines.every((l) => l.ready)) return 'READY';
  if (lines.some((l) => l.inProduction)) return 'IN_PRODUCTION';
  return 'CONFIRMED';
}

export const pendingQty = (l: { qty: number; dispatchedQty: number }): number => Math.max(0, Math.round((l.qty - l.dispatchedQty) * 1000) / 1000);

// ───────────── S-74 picking ─────────────

export interface PickCandidate {
  lotId: string;
  lotNo: string;
  /** Balance that this SO line may take (free + reserved for the line). */
  qty: number;
  producedAt: string;
  qcStatus: QcStatus;
  blocked: boolean;
  reservedFor?: string;
}

/** QC-passed, unblocked lots with stock, not reserved for another SO line; oldest first (TC-S74-02). */
export function filterPickable<T extends PickCandidate>(lots: T[], soLineId?: string): T[] {
  return lots
    .filter((l) => l.qcStatus === 'PASSED' && !l.blocked && l.qty > EPS && (!l.reservedFor || l.reservedFor === soLineId))
    .sort((a, b) => a.producedAt.localeCompare(b.producedAt) || a.lotNo.localeCompare(b.lotNo));
}

/** FIFO suggestion: fill `need` from the oldest lots first (TC-S74-03). */
export function suggestFIFO(lots: { lotId: string; qty: number; producedAt: string }[], need: number): { lotId: string; qty: number }[] {
  const out: { lotId: string; qty: number }[] = [];
  let left = need;
  for (const l of [...lots].sort((a, b) => a.producedAt.localeCompare(b.producedAt))) {
    if (left <= EPS) break;
    const take = Math.min(l.qty, left);
    if (take <= EPS) continue;
    out.push({ lotId: l.lotId, qty: Math.round(take * 1000) / 1000 });
    left -= take;
  }
  return out;
}

/** Weighbridge net differs from the picked qty by MORE than 1% (TC-S74-05). */
export function weightMismatch(picked: number, net: number | undefined, tolerancePct = 1): boolean {
  if (net === undefined || !Number.isFinite(net) || !(picked > 0)) return false;
  const diffPct = (Math.abs(net - picked) / picked) * 100;
  return Math.round(diffPct * 1e6) / 1e6 > tolerancePct;
}

export const mismatchPct = (picked: number, net: number): number => (picked > 0 ? Math.round(((net - picked) / picked) * 10000) / 100 : 0);

/** Picked quantity in kg: kg lines as-is, bag/nos lines via the item's kgPerUnit. undefined when any line can't be converted. */
export function pickedKg(rows: { qty: number; uom: string; kgPerUnit?: number }[]): number | undefined {
  let kg = 0;
  for (const r of rows) {
    if (r.uom === 'kg') kg += r.qty;
    else if (r.kgPerUnit && r.kgPerUnit > 0) kg += r.qty * r.kgPerUnit;
    else return undefined;
  }
  return Math.round(kg * 1000) / 1000;
}

// ───────────── S-75 mock e-invoice fields ─────────────

/** 12-digit mock e-way bill no. A bijection of the sequence (7919 is coprime with 9×10¹¹), so unique per invoice (TC-S75-08). */
export function ewayBillNo(seq: number): string {
  return String(100000000000 + ((seq * 7919 + 271828) % 900000000000));
}

/** Deterministic 64-hex mock IRN for an invoice number (placeholder, not filed). */
export function mockIrn(invoiceNo: string): string {
  let out = '';
  let h = 0x811c9dc5;
  for (let round = 0; out.length < 64; round++) {
    for (const ch of `${invoiceNo}#${round}`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, 64);
}

/** SOs that can be dispatched (TC-S74-01). */
export const DISPATCHABLE: SalesOrderStatus[] = ['CONFIRMED', 'IN_PRODUCTION', 'READY', 'PARTLY_DISPATCHED'];
