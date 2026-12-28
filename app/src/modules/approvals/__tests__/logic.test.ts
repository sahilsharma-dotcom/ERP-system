import { countsByType, decisionOf, diffValues, filterHistory, formatValue, isModified } from '../logic';
import type { ApprovalItem } from '@/types';

const base = (over: Partial<ApprovalItem>): ApprovalItem => ({
  id: 'ap_1', plant: 'PLX', type: 'DEMO', title: 'Demo', refType: 'DOC', refId: 'r1', raisedBy: 'PO',
  raisedAt: '2026-12-23T04:00:00.000Z', keyValue: 1, status: 'PENDING', ...over,
});

describe('approvals logic (S-90 / S-91)', () => {
  it('TC-S91-01 (logic) decision: approved / modified-and-approved / rejected / pending', () => {
    expect(decisionOf(base({ status: 'APPROVED' }))).toBe('APPROVED');
    expect(decisionOf(base({ status: 'APPROVED', originalValues: { rate: 32 }, finalValues: { rate: 30 } }))).toBe('MODIFIED');
    expect(decisionOf(base({ status: 'APPROVED', originalValues: { rate: 32 }, finalValues: { rate: 32 } }))).toBe('APPROVED');
    expect(decisionOf(base({ status: 'REJECTED', reason: 'x' }))).toBe('REJECTED');
    expect(decisionOf(base({}))).toBeNull();
  });

  it('TC-S91-01 (logic) diff of object and primitive values', () => {
    expect(diffValues({ rate: 32, qty: 10 }, { rate: 30, qty: 10 })).toEqual([
      { key: 'rate', before: 32, after: 30, changed: true },
      { key: 'qty', before: 10, after: 10, changed: false },
    ]);
    expect(diffValues(32, 30)).toEqual([{ key: 'value', before: 32, after: 30, changed: true }]);
    expect(diffValues(undefined, { a: 1 })).toEqual([{ key: 'a', before: undefined, after: 1, changed: true }]);
    expect(isModified(base({ status: 'APPROVED' }))).toBe(false);
  });

  it('TC-S91-02 (logic) filter by type, decision and date', () => {
    const rows = [
      base({ id: 'a', status: 'APPROVED', decidedAt: '2026-12-20T05:00:00.000Z' }),
      base({ id: 'b', type: 'SCRAP_RATE', status: 'APPROVED', originalValues: 1, finalValues: 2, decidedAt: '2026-12-22T05:00:00.000Z' }),
      base({ id: 'c', status: 'REJECTED', reason: 'no', decidedAt: '2026-12-23T05:00:00.000Z' }),
    ];
    expect(filterHistory(rows, { decision: 'REJECTED' }).map((r) => r.id)).toEqual(['c']);
    expect(filterHistory(rows, { decision: 'MODIFIED' }).map((r) => r.id)).toEqual(['b']);
    expect(filterHistory(rows, { type: 'DEMO' }).map((r) => r.id)).toEqual(['a', 'c']);
    expect(filterHistory(rows, { from: '2026-12-21', to: '2026-12-22' }).map((r) => r.id)).toEqual(['b']);
    expect(filterHistory(rows, {}).length).toBe(3);
  });

  it('TC-S90-05 (logic) counts by type', () => {
    expect(countsByType([base({}), base({ id: 'x' }), base({ id: 'y', type: 'SCRAP_RATE' })])).toEqual({ DEMO: 2, SCRAP_RATE: 1 });
  });

  it('formats values for display', () => {
    expect(formatValue(1234.5)).toBe('1,234.5');
    expect(formatValue(true)).toBe('Yes');
    expect(formatValue(undefined)).toBe('—');
    expect(formatValue('x')).toBe('x');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
  });
});
