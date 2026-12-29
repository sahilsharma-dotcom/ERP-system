/** Pure weighbridge rules. Reuses the scrap weighment's weight validation and simulated capture. */
import { ValidationError } from '@/lib/errors';
import { hasMaxDecimals } from '@/lib/validators';
import { simulateWeight, validateWeight, WEIGHT_MAX, WEIGHT_MIN } from '@/modules/procurement/logic';
import type { WeighPurpose } from './types';

export { validateWeight, WEIGHT_MAX, WEIGHT_MIN };

export const PURPOSES: { value: WeighPurpose; label: string }[] = [
  { value: 'SCRAP_INWARD', label: 'Scrap inward' },
  { value: 'RM_INWARD', label: 'RM inward' },
  { value: 'SALES_DISPATCH', label: 'Sales dispatch' },
  { value: 'SCRAP_SALE', label: 'Scrap sale' },
  { value: 'OTHER', label: 'Empty/Other' },
];
export const purposeLabel = (p: WeighPurpose): string => PURPOSES.find((x) => x.value === p)?.label ?? p;

/** Trucks that arrive loaded: their first weight is normally the gross. */
export const isInward = (p: WeighPurpose): boolean => p === 'SCRAP_INWARD' || p === 'RM_INWARD';

/** Gross is the higher reading and tare the lower, whichever was taken first. */
export function grossTare(first: number, second: number): { gross: number; tare: number; net: number; grossFirst: boolean } {
  if (first === second) throw new ValidationError('Second weight must differ from the first weight', { field: 'Second weight' });
  const gross = Math.max(first, second);
  const tare = Math.min(first, second);
  return { gross, tare, net: gross - tare, grossFirst: first > second };
}

/** Weighbridge fee in ₹: non-negative, at most 2 decimals. */
export function validateFee(fee: number): number {
  if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || !hasMaxDecimals(fee, 2)) throw new ValidationError('Fee must be zero or more, in rupees', { field: 'fee' });
  return fee;
}

/**
 * Simulated "capture from weighbridge" reading. The first weight of an inward truck is loaded, of an outward one empty;
 * the second reading is then on the other side of the first.
 */
export function simulateReading(purpose: WeighPurpose, first?: number): number {
  if (first === undefined) return simulateWeight(isInward(purpose) ? 'gross' : 'tare');
  if (first >= 9000) return simulateWeight('tare', first);
  return Math.min(WEIGHT_MAX, Math.max(first + 1000, simulateWeight('gross')));
}
