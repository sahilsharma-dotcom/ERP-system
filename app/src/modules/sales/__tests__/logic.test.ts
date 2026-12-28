import { canQuoteTransition, discountPctVsList, lineAmount, netRate, quoteStatus, salesTotals } from '../quotes.logic';
import { needsDiscountApproval } from '../orders.logic';
import type { Quote } from '@/types';

describe('S-71 quote logic', () => {
  it('TC-S71-02 a line: 5,000 kg × 98.00 less 2% = ₹4,80,200.00', () => {
    expect(netRate(98, 2)).toBe(96.04);
    expect(lineAmount({ qty: 5000, rate: 98, discountPct: 2 })).toBe(480200);
    expect(lineAmount({ qty: 3, rate: 10.005 })).toBe(30.03);
  });

  it('TC-S71-03 GST: intra-state CGST+SGST, inter-state IGST', () => {
    const lines = [{ qty: 5000, rate: 98, gstRate: 18 }];
    const intra = salesTotals(lines, '05', '05');
    expect(intra).toMatchObject({ taxable: 490000, cgst: 44100, sgst: 44100, igst: 0, tax: 88200, total: 578200, interState: false });
    const inter = salesTotals(lines, '09', '05');
    expect(inter).toMatchObject({ cgst: 0, sgst: 0, igst: 88200, total: 578200, interState: true });
  });

  it('TC-S71-03 mixed GST rates are taxed per rate and the total is rounded to the rupee', () => {
    const t = salesTotals([{ qty: 10, rate: 10.55, gstRate: 18 }, { qty: 100, rate: 3.33, gstRate: 5 }], '05', '05');
    expect(t.byRate.map((r) => r.ratePct)).toEqual([5, 18]);
    expect(t.taxable).toBe(438.5);
    expect(t.tax).toBe(35.64); // 16.65 + 18.99
    expect(t.gross).toBe(474.14);
    expect(t.total).toBe(474);
    expect(t.roundOff).toBe(-0.14);
  });

  it('TC-S71-04 allowed status transitions', () => {
    expect(canQuoteTransition('DRAFT', 'SENT')).toBe(true);
    expect(canQuoteTransition('SENT', 'ACCEPTED')).toBe(true);
    expect(canQuoteTransition('DRAFT', 'ACCEPTED')).toBe(true);
    expect(canQuoteTransition('ACCEPTED', 'DRAFT')).toBe(false);
    expect(canQuoteTransition('ACCEPTED', 'SENT')).toBe(false);
  });

  it('TC-S71-05 EXPIRED is derived once the validity date has passed and the quote is not accepted', () => {
    const q = { status: 'SENT', validUntil: '2026-12-22' } as Quote;
    expect(quoteStatus(q, '2026-12-23')).toBe('EXPIRED');
    expect(quoteStatus(q, '2026-12-22')).toBe('SENT');
    expect(quoteStatus({ ...q, status: 'ACCEPTED' }, '2026-12-23')).toBe('ACCEPTED');
    expect(quoteStatus({ ...q, status: 'DRAFT' }, '2027-01-01')).toBe('EXPIRED');
  });
});

describe('S-72 discount approval rule', () => {
  it('TC-S72-04 exactly 3% below list is allowed', () => {
    expect(needsDiscountApproval(100, 97, 3)).toBe(false);
    expect(discountPctVsList(100, 97)).toBe(3);
  });
  it('TC-S72-05 3.01% below list needs approval', () => {
    expect(needsDiscountApproval(100, 96.99, 3)).toBe(true);
  });
  it('TC-S72-11 a 5% threshold allows 4% off', () => {
    expect(needsDiscountApproval(100, 96, 5)).toBe(false);
    expect(needsDiscountApproval(100, 96, 3)).toBe(true);
  });
  it('no list rate or a premium never needs approval', () => {
    expect(needsDiscountApproval(undefined, 50, 3)).toBe(false);
    expect(needsDiscountApproval(100, 105, 3)).toBe(false);
    expect(discountPctVsList(0, 5)).toBe(0);
  });
});
