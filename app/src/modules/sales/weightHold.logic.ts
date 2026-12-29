/** Ticket 14: pure rules for the Dispatch weight hold. */

export const DEFAULT_DISPATCH_WEIGHT_TOLERANCE_PCT = 0.5;

export interface WeightDifference {
  /** Loaded net minus invoiced weight, kg (negative = short loaded). */
  diffKg: number;
  /** diffKg as % of the invoiced weight, 2 decimals. */
  diffPct: number;
  /** |diff| is at most the tolerance. */
  withinTolerance: boolean;
}

/** Loaded net (weigh slip) vs invoiced kg. Beyond tolerance means strictly more than `tolerancePct` either way. */
export function weightDifference(loadedNet: number, invoicedKg: number, tolerancePct: number): WeightDifference {
  const diffKg = Math.round((loadedNet - invoicedKg) * 1000) / 1000;
  const exact = invoicedKg > 0 ? (diffKg / invoicedKg) * 100 : 0;
  return {
    diffKg,
    diffPct: Math.round(exact * 100) / 100,
    withinTolerance: Math.round(Math.abs(exact) * 1e6) / 1e6 <= tolerancePct,
  };
}
