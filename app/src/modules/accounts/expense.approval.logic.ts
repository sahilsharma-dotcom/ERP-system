// Pure helpers for the Expense voucher approval (ticket 03). No store access.

/** "Modify" edits each line's rate: originalValues / finalValues are `{ 'Line 1 rate': 3000, ... }`. */
export const rateKey = (i: number): string => `Line ${i + 1} rate`;

export const ratesOf = (lines: { rate: number }[]): Record<string, number> =>
  Object.fromEntries(lines.map((l, i) => [rateKey(i), l.rate]));

/** The rate for line `i` from final values, falling back to the line's own rate. */
export const rateFor = (finalValues: unknown, i: number, fallback: number): number => {
  const r = (finalValues as Record<string, unknown> | undefined)?.[rateKey(i)];
  return typeof r === 'number' && r > 0 ? r : fallback;
};
