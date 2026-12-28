/** Pure sales-order rules (S-72). */
import { discountPctVsList } from './quotes.logic';

/**
 * A line needs Plant Head approval when the offered (net) rate is MORE than
 * `thresholdPct` below the list rate. Exactly the threshold is allowed (TC-S72-04/05).
 */
export function needsDiscountApproval(listRate: number | undefined, offeredRate: number, thresholdPct: number): boolean {
  if (!listRate || listRate <= 0) return false;
  return discountPctVsList(listRate, offeredRate) > thresholdPct;
}
