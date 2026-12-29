/** Cost allocation rules (ticket 04). Pure: no store access. Money is reconciled in paise. */
import type { CostAllocation, CostAllocationInput } from './types';

const paise = (x: number): number => Math.round(x * 100);
/** Percent in hundredths of a percent (2 decimals). */
const bp = (x: number): number => Math.round(x * 100);

export interface AllocationCheck {
  /** Rupee share per line, in input order (PCT rounded to the paisa, remainder on the last line). */
  amounts: number[];
  /** Taxable value still to allocate (negative = over-allocated). */
  remaining: number;
  /** Why the allocation cannot be saved, if it can't. */
  error?: string;
}

/** Work out each line's rupee share and whether the split adds up to the taxable value exactly. */
export function checkAllocation(input: CostAllocationInput, taxable: number): AllocationCheck {
  const lines = input.lines;
  const totalP = paise(taxable);
  let amountsP: number[];
  if (input.mode === 'PCT') {
    amountsP = lines.map((l) => Math.round((totalP * bp(l.value)) / 10000));
    if (lines.reduce((s, l) => s + bp(l.value), 0) === 10000 && amountsP.length) {
      // Rounding to the paisa: the last line takes the remainder so the split sums exactly.
      amountsP[amountsP.length - 1] += totalP - amountsP.reduce((a, b) => a + b, 0);
    }
  } else {
    amountsP = lines.map((l) => paise(l.value));
  }
  const amounts = amountsP.map((p) => p / 100);
  const remaining = (totalP - amountsP.reduce((a, b) => a + b, 0)) / 100;

  let error: string | undefined;
  const seen = new Set<string>();
  for (const [i, l] of lines.entries()) {
    if (!l.costCentreId) error ??= `Line ${i + 1}: pick a cost centre`;
    else if (seen.has(l.costCentreId)) error ??= `Line ${i + 1}: that cost centre is already used`;
    seen.add(l.costCentreId);
    if (!(Number.isFinite(l.value) && l.value > 0)) error ??= `Line ${i + 1}: ${input.mode === 'PCT' ? '%' : 'amount'} must be more than 0`;
  }
  if (!error && input.mode === 'PCT') {
    const pct = lines.reduce((s, l) => s + bp(l.value), 0) / 100;
    if (pct !== 100) error = `Cost allocation must total 100% (now ${pct}%)`;
  } else if (!error && remaining !== 0) {
    error = `Cost allocation must add up to the taxable value ${(totalP / 100).toFixed(2)} (${remaining > 0 ? `${remaining.toFixed(2)} unallocated` : `${(-remaining).toFixed(2)} over`})`;
  }
  return { amounts, remaining, error };
}

/** The stored allocation from a checked input (check `error` first). */
export function toAllocation(input: CostAllocationInput, check: AllocationCheck): CostAllocation {
  return { mode: input.mode, lines: input.lines.map((l, i) => ({ costCentreId: l.costCentreId, value: l.value, amount: check.amounts[i] })) };
}
