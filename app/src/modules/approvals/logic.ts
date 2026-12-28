/** Pure helpers for the approvals inbox and history (S-90 / S-91). */
import { formatNumber } from '@/lib/format';
import { istDate } from '@/lib/time';
import type { ApprovalItem } from '@/types';

export type Decision = 'APPROVED' | 'MODIFIED' | 'REJECTED';

export interface DiffRow {
  key: string;
  before: unknown;
  after: unknown;
  changed: boolean;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Field-by-field before/after. Primitives compare as a single `value` row. */
export function diffValues(original: unknown, final: unknown): DiffRow[] {
  if (isPlainObject(original) || isPlainObject(final)) {
    const o = isPlainObject(original) ? original : {};
    const f = isPlainObject(final) ? final : {};
    const keys = [...new Set([...Object.keys(o), ...Object.keys(f)])];
    return keys.map((key) => ({ key, before: o[key], after: f[key], changed: !same(o[key], f[key]) }));
  }
  return [{ key: 'value', before: original, after: final, changed: !same(original, final) }];
}

/** Approved with final values that differ from the original ("Modify", S-15). */
export const isModified = (a: ApprovalItem): boolean =>
  a.status === 'APPROVED' && a.finalValues !== undefined && diffValues(a.originalValues, a.finalValues).some((d) => d.changed);

export function decisionOf(a: ApprovalItem): Decision | null {
  if (a.status === 'REJECTED') return 'REJECTED';
  if (a.status === 'APPROVED') return isModified(a) ? 'MODIFIED' : 'APPROVED';
  return null;
}

export const DECISION_LABEL: Record<Decision, string> = {
  APPROVED: 'Approved',
  MODIFIED: 'Modified & approved',
  REJECTED: 'Rejected',
};

export interface HistoryFilter {
  type?: string;
  decision?: Decision;
  /** Inclusive IST dates, YYYY-MM-DD, on `decidedAt`. */
  from?: string;
  to?: string;
}

export function filterHistory(items: ApprovalItem[], f: HistoryFilter = {}): ApprovalItem[] {
  return items.filter((a) => {
    const d = decisionOf(a);
    if (!d) return false;
    if (f.type && a.type !== f.type) return false;
    if (f.decision && d !== f.decision) return false;
    const day = a.decidedAt ? istDate(a.decidedAt) : '';
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    return true;
  });
}

export function countsByType(items: ApprovalItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of items) out[a.type] = (out[a.type] ?? 0) + 1;
  return out;
}

/** Display a before/after value. */
export function formatValue(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'number') return Number.isInteger(v) ? formatNumber(v, 0) : formatNumber(v, 2).replace(/0+$/, '').replace(/\.$/, '');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

/** "rate" → "Rate", "ratePerKg" → "Rate per kg". Keys that already contain spaces are kept. */
export const humanKey = (k: string): string =>
  /\s/.test(k) ? k : k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
