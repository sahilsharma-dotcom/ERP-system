/** Pure production rules (S-20, S-21, S-22). No store access. */
import { ValidationError } from '@/lib/errors';
import { DOWNTIME_REASONS, type DowntimeRow } from '@/types';

export { shiftFor } from '@/lib/time';

export type YieldBand = 'GREEN' | 'AMBER' | 'RED';

export const MAX_DOWNTIME_MIN = 480;
/** Amber band width below target (S-21 AC5). */
export const AMBER_POINTS = 3;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Output ÷ input in %, 2 decimals (TC-S21-03). Input must be > 0. */
export function yieldPct(outputKg: number, inputKg: number): number {
  if (!(inputKg > 0)) throw new ValidationError('Input must be more than 0 kg');
  return round2((outputKg / inputKg) * 100);
}

/** Green at/above target, amber within 3 points, red below (TC-S21-05). */
export function yieldBand(y: number, target: number): YieldBand {
  const gap = round2(target - y);
  if (gap <= 0) return 'GREEN';
  if (gap <= AMBER_POINTS) return 'AMBER';
  return 'RED';
}

export interface Unaccounted {
  kg: number;
  pct: number;
  remarkRequired: boolean;
  /** Output + waste exceed input (invalid). */
  exceeds: boolean;
}

/** Input − output − waste. A remark is needed only when the loss is strictly above `thresholdPct` (TC-S21-08). */
export function unaccounted(inputKg: number, outputKg: number, wasteKg: number, thresholdPct = 2): Unaccounted {
  const kg = Math.round((inputKg - outputKg - wasteKg) * 1000) / 1000;
  const pct = inputKg > 0 ? round2((kg / inputKg) * 100) : 0;
  return { kg, pct, remarkRequired: pct > thresholdPct, exceeds: kg < -1e-9 };
}

/** Basic quantity checks (TC-S21-04, TC-S21-09). */
export function validateQuantities(inputKg: number, outputKg: number, wasteKg: number): void {
  if (!(inputKg > 0)) throw new ValidationError('Input must be more than 0 kg');
  if (!(outputKg >= 0) || !(wasteKg >= 0)) throw new ValidationError('Output and waste cannot be negative');
  if (unaccounted(inputKg, outputKg, wasteKg).exceeds) throw new ValidationError('Output and waste exceed input');
}

/** S-22: positive minutes, known reasons, remark for "Other", total ≤ 480 per shift. */
export function validateDowntime(rows: DowntimeRow[]): void {
  let total = 0;
  for (const r of rows) {
    if (!Number.isFinite(r.minutes) || r.minutes <= 0) throw new ValidationError('Downtime minutes must be more than 0');
    if (!DOWNTIME_REASONS.includes(r.reason)) throw new ValidationError(`Unknown downtime reason "${r.reason}"`);
    if (r.reason === 'Other' && !r.remark?.trim()) throw new ValidationError('A remark is required when the reason is "Other"');
    total += r.minutes;
  }
  if (total > MAX_DOWNTIME_MIN) throw new ValidationError(`Downtime cannot exceed ${MAX_DOWNTIME_MIN} min per shift`);
}

export const totalDowntime = (rows: { minutes: number }[]): number => rows.reduce((s, r) => s + (r.minutes || 0), 0);

/** Target yield: 0–100 with at most 1 decimal (TC-S20-05). */
export function validateTarget(t: number): void {
  if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > 100) throw new ValidationError('Target yield must be between 0 and 100');
  if (Math.abs(t * 10 - Math.round(t * 10)) > 1e-9) throw new ValidationError('Target yield can have at most 1 decimal');
}
