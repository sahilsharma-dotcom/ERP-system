/** Money in whole paise, so sums and comparisons of rupee amounts are exact. */
export const paise = (rupees: number): number => Math.round(rupees * 100);
