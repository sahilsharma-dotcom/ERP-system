import { describe, expect, it } from 'vitest';
import { amountInWords, roundOff } from '@/lib/gst';
import { deriveSOStatus, ewayBillNo, filterPickable, mockIrn, suggestFIFO, weightMismatch, type SOLineFacts } from '../fulfil.logic';

const line = (p: Partial<SOLineFacts> = {}): SOLineFacts => ({ qty: 10000, dispatchedQty: 0, invoicedQty: 0, ready: false, inProduction: false, ...p });

describe('S-73 deriveSOStatus', () => {
  it('TC-S73-01 status for every stage of the order', () => {
    expect(deriveSOStatus('PENDING_APPROVAL', [line()])).toBe('PENDING_APPROVAL');
    expect(deriveSOStatus('DRAFT', [line()])).toBe('DRAFT');
    expect(deriveSOStatus('CONFIRMED', [line()])).toBe('CONFIRMED');
    expect(deriveSOStatus('CONFIRMED', [line({ inProduction: true }), line()])).toBe('IN_PRODUCTION');
    expect(deriveSOStatus('CONFIRMED', [line({ ready: true }), line({ ready: true })])).toBe('READY');
    expect(deriveSOStatus('CONFIRMED', [line({ dispatchedQty: 4000 })])).toBe('PARTLY_DISPATCHED');
    expect(deriveSOStatus('PARTLY_DISPATCHED', [line({ dispatchedQty: 10000 })])).toBe('DISPATCHED');
    expect(deriveSOStatus('DISPATCHED', [line({ dispatchedQty: 10000, invoicedQty: 10000 })])).toBe('INVOICED');
  });

  it('TC-S73-01 a partly invoiced, fully dispatched order is still DISPATCHED', () => {
    expect(deriveSOStatus('DISPATCHED', [line({ dispatchedQty: 10000, invoicedQty: 4000 })])).toBe('DISPATCHED');
  });

  it('TC-S73-02 an MTS order with stock available goes from CONFIRMED straight to READY', () => {
    expect(deriveSOStatus('CONFIRMED', [line({ ready: true })])).toBe('READY');
  });
});

describe('S-74 picking rules', () => {
  const lot = (id: string, qty: number, producedAt: string, p: Partial<Parameters<typeof filterPickable>[0][number]> = {}) =>
    ({ lotId: id, lotNo: id, qty, producedAt, qcStatus: 'PASSED' as const, blocked: false, ...p });

  it('TC-S74-02 only QC-passed, unheld lots not reserved for another SO line', () => {
    const lots = [
      lot('passed', 100, '2026-12-01'),
      lot('pending', 100, '2026-12-02', { qcStatus: 'PENDING' }),
      lot('hold', 100, '2026-12-03', { qcStatus: 'HOLD', blocked: true }),
      lot('failed', 100, '2026-12-04', { qcStatus: 'FAILED' }),
      lot('other', 100, '2026-12-05', { reservedFor: 'sol-other' }),
      lot('mine', 100, '2026-12-06', { reservedFor: 'sol-mine' }),
      lot('empty', 0, '2026-11-01'),
    ];
    expect(filterPickable(lots, 'sol-mine').map((l) => l.lotId)).toEqual(['passed', 'mine']);
    expect(filterPickable(lots).map((l) => l.lotId)).toEqual(['passed']);
  });

  it('TC-S74-03 suggestFIFO takes the oldest lots first', () => {
    const lots = [lot('c', 4000, '2026-12-10'), lot('a', 5000, '2026-12-01'), lot('b', 8000, '2026-12-05')];
    expect(suggestFIFO(lots, 12000)).toEqual([{ lotId: 'a', qty: 5000 }, { lotId: 'b', qty: 7000 }]);
    expect(suggestFIFO(lots, 0)).toEqual([]);
    expect(suggestFIFO(lots, 99999).reduce((s, p) => s + p.qty, 0)).toBe(17000);
  });

  it('TC-S74-05 weight mismatch above 1% only', () => {
    expect(weightMismatch(20000, 20200)).toBe(false);
    expect(weightMismatch(20000, 20201)).toBe(true);
    expect(weightMismatch(20000, 19799)).toBe(true);
    expect(weightMismatch(20000, undefined)).toBe(false);
  });
});

describe('S-75 invoice maths', () => {
  it('TC-S75-04 roundOff to the rupee', () => {
    expect(roundOff(1456.78)).toEqual({ total: 1457, roundOff: 0.22 });
    expect(roundOff(1456.5)).toEqual({ total: 1457, roundOff: 0.5 });
    expect(roundOff(1456.49)).toEqual({ total: 1456, roundOff: -0.49 });
  });

  it('TC-S75-05 amountInWords(1457)', () => {
    expect(amountInWords(1457)).toBe('Rupees One Thousand Four Hundred Fifty-Seven Only');
  });

  it('TC-S75-06 amountInWords lakh / crore / paise', () => {
    expect(amountInWords(1234567)).toBe('Rupees Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Only');
    expect(amountInWords(10000000)).toBe('Rupees One Crore Only');
    expect(amountInWords(578200.5)).toBe('Rupees Five Lakh Seventy-Eight Thousand Two Hundred and Fifty Paise Only');
  });

  it('TC-S75-08 the mock e-way bill no. is 12 digits and unique per sequence', () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 2000; n++) {
      const e = ewayBillNo(n);
      expect(e).toMatch(/^\d{12}$/);
      seen.add(e);
    }
    expect(seen.size).toBe(2000);
    expect(mockIrn('PLX/INV/26-27/0001')).toMatch(/^[0-9a-f]{64}$/);
    expect(mockIrn('PLX/INV/26-27/0001')).not.toBe(mockIrn('PLX/INV/26-27/0002'));
  });
});
