import { gstSplit, roundOff, amountInWords, round2 } from '../gst';

describe('lib/gst (shared; TCs from S-16 and S-75)', () => {
  it('TC-S16-02 intra-state gives CGST + SGST', () => {
    expect(gstSplit(100000, 18, '05', '05')).toEqual({ cgst: 9000, sgst: 9000, igst: 0, total: 18000 });
  });
  it('TC-S16-03 inter-state gives IGST', () => {
    expect(gstSplit(100000, 18, '09', '05')).toEqual({ cgst: 0, sgst: 0, igst: 18000, total: 18000 });
  });
  it('TC-S16-04 halves always add up to the total tax', () => {
    const r = gstSplit(1001, 5, '05', '05');
    expect(r.cgst).toBe(25.03);
    expect(r.sgst).toBe(25.02);
    expect(round2(r.cgst + r.sgst)).toBe(50.05);
  });
  it('TC-S75-04 roundOff to the nearest rupee', () => {
    expect(roundOff(1456.78)).toEqual({ total: 1457, roundOff: 0.22 });
    expect(roundOff(1456.5)).toEqual({ total: 1457, roundOff: 0.5 });
    expect(roundOff(1456.49)).toEqual({ total: 1456, roundOff: -0.49 });
  });
  it('TC-S75-05 amountInWords (Indian system)', () => {
    expect(amountInWords(1457)).toBe('Rupees One Thousand Four Hundred Fifty-Seven Only');
  });
  it('TC-S75-06 lakh, crore and paise', () => {
    expect(amountInWords(1234567)).toBe('Rupees Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Only');
    expect(amountInWords(10000000)).toBe('Rupees One Crore Only');
    expect(amountInWords(578200.5)).toBe('Rupees Five Lakh Seventy-Eight Thousand Two Hundred and Fifty Paise Only');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
  });
});
