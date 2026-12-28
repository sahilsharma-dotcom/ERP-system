/** Pure packaging rules (S-60 UOM, S-62 receipt tolerance, S-63 order maths). No store access. */
import { ValidationError } from '@/lib/errors';
import type { BagSpec, PROStage, PurchaseOrderStatus } from '@/types';
import { OverReceiptError } from './errors';

const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/** Fabric kg = length (m) × width (m) × GSM ÷ 1000. */
export const fabricKg = (lengthM: number, widthM: number, gsm: number): number => r3((lengthM * widthM * gsm) / 1000);

/** Inverse of fabricKg: metres of fabric in `kg`. */
export function fabricMetres(kg: number, widthM: number, gsm: number): number {
  if (!(widthM > 0) || !(gsm > 0)) throw new ValidationError('Width and GSM must be more than 0');
  return r3((kg * 1000) / (widthM * gsm));
}

/** Bags → whole bales + loose bags. */
export function toBales(bags: number, perBale: number): { bales: number; loose: number } {
  if (!(perBale > 0)) throw new ValidationError('Bags per bale must be more than 0');
  const b = Math.max(0, Math.round(bags));
  return { bales: Math.floor(b / perBale), loose: b % perBale };
}

/** Fabric needed (kg) = qty × bag width (m) × bag length (m) × 2 layers × GSM ÷ 1000. */
export const fabricRequired = (qtyBags: number, widthM: number, lengthM: number, gsm: number): number =>
  r3((qtyBags * widthM * lengthM * 2 * gsm) / 1000);

/** Fabric per bag (kg) for a bag spec. */
export const fabricPerBagKg = (s: Pick<BagSpec, 'widthMm' | 'lengthMm' | 'gsm'>): number =>
  (s.widthMm / 1000) * (s.lengthMm / 1000) * 2 * (s.gsm / 1000);

/** Progress stages of a production order; lamination only when the bag is laminated (TC-S63-09). */
export const proStages = (laminated: boolean): PROStage[] =>
  laminated ? ['FABRIC', 'LAMINATION', 'PRINTING', 'STITCHING', 'BALED'] : ['FABRIC', 'PRINTING', 'STITCHING', 'BALED'];

export const PRO_STAGE_LABEL: Record<PROStage, string> = {
  FABRIC: 'Fabric', LAMINATION: 'Lamination', PRINTING: 'Printing', STITCHING: 'Stitching', BALED: 'Baled',
};

/** Plant stage id → production-order stage. Only these stages can be logged against an order. */
export const PRO_STAGE_FOR: Record<string, PROStage> = {
  CIRCULAR_LOOMS: 'FABRIC', LAMINATION: 'LAMINATION', PRINTING: 'PRINTING', CUTTING_STITCHING: 'STITCHING', BALING: 'BALED',
};

export interface MaterialCheck {
  required: number;
  available: number;
  shortfall: number;
  ok: boolean;
}

export function materialCheck(required: number, available: number): MaterialCheck {
  const shortfall = r3(Math.max(0, required - available));
  return { required: r3(required), available: r3(available), shortfall, ok: shortfall <= 0 };
}

/** Allowed over-receipt against a PO line (S-62 AC2). */
export const OVER_RECEIPT_PCT = 5;

/** Throws unless `qty` (> 0) fits within ordered × (1 + 5%) after what is already received. */
export function checkReceipt(ordered: number, alreadyReceived: number, qty: number, tolerancePct = OVER_RECEIPT_PCT): void {
  if (!(qty > 0)) throw new ValidationError('Received qty must be more than 0');
  const max = ordered * (1 + tolerancePct / 100);
  if (alreadyReceived + qty > max + 1e-9) {
    throw new OverReceiptError(`Only up to ${r3(max - alreadyReceived)} more can be received (PO qty + ${tolerancePct}%)`, { max: r3(max - alreadyReceived) });
  }
}

export function poStatusFor(lines: { qty: number; receivedQty: number }[]): PurchaseOrderStatus {
  if (lines.length && lines.every((l) => l.receivedQty >= l.qty - 1e-9)) return 'CLOSED';
  if (lines.some((l) => l.receivedQty > 0)) return 'PARTLY_RECEIVED';
  return 'OPEN';
}
