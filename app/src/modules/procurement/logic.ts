/** Pure business rules for scrap procurement (S-11 … S-19). No store access. */
import { ValidationError } from '@/lib/errors';
import { round2 } from '@/lib/gst';
import { hasMaxDecimals } from '@/lib/validators';
import { minutesBetween } from '@/lib/time';
import type { Deduction, PaymentMode, ScrapReceipt } from '@/types';

// ───────── S-11 weighment ─────────
export const WEIGHT_MIN = 1000;
export const WEIGHT_MAX = 60000;

/** Weighbridge reading: integer kg, 1,000–60,000 inclusive. */
export function validateWeight(kg: number, label = 'Weight'): number {
  if (typeof kg !== 'number' || !Number.isFinite(kg) || !Number.isInteger(kg)) throw new ValidationError(`${label} must be a whole number of kg`, { field: label });
  if (kg < WEIGHT_MIN || kg > WEIGHT_MAX) throw new ValidationError(`${label} must be between 1,000 and 60,000 kg`, { field: label });
  return kg;
}

export const netWeight = (gross: number, tare: number): number => gross - tare;

/** Simulated weighbridge capture (S-11 AC6). */
export function simulateWeight(kind: 'gross' | 'tare', gross?: number): number {
  const r = Math.random();
  if (kind === 'gross') return Math.round(9000 + r * 19000);
  const maxTare = Math.min(9500, (gross ?? 20000) - 500);
  return Math.max(WEIGHT_MIN, Math.round(5200 + r * Math.max(0, maxTare - 5200)));
}

// ───────── S-12 sorting ─────────
export const SCRAP_GRADES = ['CLEAR', 'GREEN', 'BROWN', 'MIXED', 'REJECTS'] as const;

export interface Variance {
  sortedKg: number;
  diffKg: number;
  diffPct: number;
  withinTolerance: boolean;
}

/** Sorted total vs net (±tolerance % of net, inclusive). Accepts kg rows or a total. */
export function sortingVariance(net: number, rows: number[] | number, tolerancePct = 0.5): Variance {
  const sortedKg = Array.isArray(rows) ? round2(rows.reduce((a, b) => a + (Number(b) || 0), 0)) : rows;
  const diffKg = round2(sortedKg - net);
  const diffPct = net ? (diffKg / net) * 100 : 0;
  return { sortedKg, diffKg, diffPct, withinTolerance: Math.abs(diffKg) <= (net * tolerancePct) / 100 + 1e-9 };
}

// ───────── S-13 deductions ─────────
export interface DeductionPct {
  moisture?: number;
  labels?: number;
  dirt?: number;
}

/** Round half up to whole kg. */
export const roundKg = (n: number): number => Math.floor(n + 0.5 + 1e-9);

export function validateDeduction(pct: DeductionPct, fixedKg = 0): void {
  for (const [k, v] of Object.entries(pct)) {
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) throw new ValidationError(`${k} % must be between 0 and 100`, { field: k });
  }
  if (typeof fixedKg !== 'number' || !Number.isFinite(fixedKg) || fixedKg < 0) throw new ValidationError('Fixed deduction cannot be negative', { field: 'fixedKg' });
}

/** Accepted kg = sorted × (1 − Σ%) − fixed, rounded to whole kg (half up), floored at 0. */
export function acceptedKg(sortedKg: number, pct: DeductionPct = {}, fixedKg = 0): number {
  validateDeduction(pct, fixedKg);
  const totalPct = (pct.moisture ?? 0) + (pct.labels ?? 0) + (pct.dirt ?? 0);
  return Math.max(0, roundKg(sortedKg * (1 - totalPct / 100) - fixedKg));
}

export const toPct = (d?: Partial<Deduction>): DeductionPct => ({ moisture: d?.moisturePct ?? 0, labels: d?.labelsPct ?? 0, dirt: d?.dirtPct ?? 0 });

/** Default deduction for a grade: Rejects are 100% deducted (S-13 AC4). */
export const defaultDeduction = (gradeId: string): Deduction => ({ moisturePct: 0, labelsPct: 0, dirtPct: gradeId === 'REJECTS' ? 100 : 0, fixedKg: 0 });

// ───────── S-14 rates ─────────
export function validateRate(rate: number, label = 'Rate'): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) throw new ValidationError(`${label} must be more than ₹0`, { field: label });
  if (!hasMaxDecimals(rate, 2)) throw new ValidationError(`${label} can have at most 2 decimals`, { field: label });
  return rate;
}

export const lineAmount = (kg: number, rate: number): number => round2(kg * rate);

/** More than `pct`% above the average is flagged (exactly +pct% is not). */
export function isRateAboveThreshold(rate: number, avg: number | null | undefined, pct: number): boolean {
  if (!avg) return false;
  return rate > round2(avg * (1 + pct / 100)) + 1e-9;
}

export const deviationPct = (rate: number, ref: number | null | undefined): number | null => (ref ? ((rate - ref) / ref) * 100 : null);

export function weightedAverage(points: { rate: number; kg: number }[]): number | null {
  const kg = points.reduce((a, p) => a + p.kg, 0);
  if (!kg) return null;
  return round2(points.reduce((a, p) => a + p.rate * p.kg, 0) / kg);
}

// ───────── S-17 payments ─────────
export const PAYMENT_MODES: PaymentMode[] = ['CASH', 'UPI', 'NEFT', 'CHEQUE'];
export type DuesBucket = 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING';

export function duesBucket(dueDate: string, todayDate: string): DuesBucket {
  if (dueDate < todayDate) return 'OVERDUE';
  if (dueDate === todayDate) return 'DUE_TODAY';
  return 'UPCOMING';
}

export function validatePayment(p: { amount: number; mode: string; reference?: string }): void {
  if (!PAYMENT_MODES.includes(p.mode as PaymentMode)) throw new ValidationError('Mode must be Cash, UPI, NEFT or Cheque', { field: 'mode' });
  if (typeof p.amount !== 'number' || !Number.isFinite(p.amount) || p.amount <= 0) throw new ValidationError('Amount must be more than ₹0', { field: 'amount' });
  if (!hasMaxDecimals(p.amount, 2)) throw new ValidationError('Amount can have at most 2 decimals', { field: 'amount' });
  if (p.mode !== 'CASH' && !p.reference?.trim()) throw new ValidationError('A reference (UTR / cheque no.) is required', { field: 'reference' });
}

// ───────── S-18 list ─────────
export const STUCK_MINUTES = 240;
/** Billed receipts wait on payment (tracked in Dues), so they are not "stuck". */
const FINAL: ScrapReceipt['status'][] = ['BILLED', 'PAID'];

/** Same status for more than 4 hours. */
export const isStuck = (r: Pick<ScrapReceipt, 'status' | 'statusAt'>, at: Date | string = new Date()): boolean =>
  !FINAL.includes(r.status) && minutesBetween(r.statusAt, at) > STUCK_MINUTES;

/** Σ accepted kg once deductions exist, else undefined (list shows "—"). */
export const totalAccepted = (r: Pick<ScrapReceipt, 'lines'>): number | undefined =>
  r.lines.length && r.lines.some((l) => l.acceptedKg !== undefined) ? r.lines.reduce((a, l) => a + (l.acceptedKg ?? 0), 0) : undefined;
