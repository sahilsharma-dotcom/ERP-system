import { formatINR, formatKg, formatMT, formatDate, formatPct, formatNumber } from '../format';

describe('lib/format (S-01)', () => {
  it('TC-S01-01 formatINR uses Indian grouping', () => {
    expect(formatINR(1234567)).toBe('₹12,34,567.00');
  });
  it('TC-S01-02 formatINR zero, fractions and negatives', () => {
    expect(formatINR(0)).toBe('₹0.00');
    expect(formatINR(999.5)).toBe('₹999.50');
    expect(formatINR(-2500)).toBe('-₹2,500.00');
  });
  it('TC-S01-03 formatINR crore grouping', () => {
    expect(formatINR(10000000)).toBe('₹1,00,00,000.00');
  });
  it('TC-S01-04 formatKg', () => {
    expect(formatKg(12250)).toBe('12,250 kg');
    expect(formatKg(1234567)).toBe('12,34,567 kg');
  });
  it('TC-S01-05 formatMT converts kg to MT with 2 decimals', () => {
    expect(formatMT(12250)).toBe('12.25 MT');
    expect(formatMT(500)).toBe('0.50 MT');
  });
  it('TC-S01-06 formatDate DD-MMM-YYYY', () => {
    expect(formatDate(new Date('2026-12-23'))).toBe('23-Dec-2026');
    expect(formatDate('2026-01-05')).toBe('05-Jan-2026');
  });
  it('TC-S01-06b formatDate renders the IST calendar date', () => {
    // 20:00 UTC on 23-Dec is 01:30 IST on 24-Dec
    expect(formatDate('2026-12-23T20:00:00Z')).toBe('24-Dec-2026');
  });
  it('TC-S01-07 formatDate(null) is an em dash', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });
  it('formatPct and formatNumber helpers', () => {
    expect(formatPct(82.66)).toBe('82.7%');
    expect(formatPct(null)).toBe('—');
    expect(formatNumber(1234567.891, 2)).toBe('12,34,567.89');
  });
});
