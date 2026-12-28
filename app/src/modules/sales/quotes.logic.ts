/** Pure quote / sales-line maths and status rules (S-71). */
import { gstSplit, round2, roundOff } from '@/lib/gst';
import type { QuoteStatus, Quote } from '@/types';

/** Rate after the line discount, rounded to paise. */
export const netRate = (rate: number, discountPct = 0): number => round2(rate * (1 - (discountPct || 0) / 100));

/** qty × net rate (TC-S71-02). */
export const lineAmount = (l: { qty: number; rate: number; discountPct?: number }): number => round2(l.qty * netRate(l.rate, l.discountPct));

/** % below list (positive = discount). 0 when there is no list rate. */
export const discountPctVsList = (listRate: number | undefined, offeredRate: number): number =>
  listRate && listRate > 0 ? round2(((listRate - offeredRate) / listRate) * 100) : 0;

export interface TaxRow {
  ratePct: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface SalesTotals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  /** taxable + tax, before rounding. */
  gross: number;
  roundOff: number;
  /** Rounded to the rupee. */
  total: number;
  interState: boolean;
  byRate: TaxRow[];
}

/** GST by place of supply, grouped per GST rate (TC-S71-03). */
export function salesTotals(lines: { qty: number; rate: number; discountPct?: number; gstRate: number }[], placeOfSupply: string, ourState: string): SalesTotals {
  const groups = new Map<number, number>();
  for (const l of lines) groups.set(l.gstRate, round2((groups.get(l.gstRate) ?? 0) + lineAmount(l)));
  const byRate: TaxRow[] = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ratePct, taxable]) => {
      const s = gstSplit(taxable, ratePct, placeOfSupply, ourState);
      return { ratePct, taxable, cgst: s.cgst, sgst: s.sgst, igst: s.igst };
    });
  const add = (k: keyof Omit<TaxRow, 'ratePct'>) => round2(byRate.reduce((s, r) => s + r[k], 0));
  const taxable = add('taxable');
  const cgst = add('cgst');
  const sgst = add('sgst');
  const igst = add('igst');
  const tax = round2(cgst + sgst + igst);
  const gross = round2(taxable + tax);
  const r = roundOff(gross);
  return { taxable, cgst, sgst, igst, tax, gross, roundOff: r.roundOff, total: r.total, interState: placeOfSupply !== ourState, byRate };
}

/** Stored-status transitions. EXPIRED is never stored; it is derived (TC-S71-05). */
const TRANSITIONS: Record<Exclude<QuoteStatus, 'EXPIRED'>, QuoteStatus[]> = {
  DRAFT: ['SENT', 'ACCEPTED'],
  SENT: ['ACCEPTED', 'DRAFT'],
  ACCEPTED: [],
};

export const canQuoteTransition = (from: QuoteStatus, to: QuoteStatus): boolean =>
  from !== 'EXPIRED' && TRANSITIONS[from].includes(to);

/** Status as shown: an un-accepted quote past its validity date is EXPIRED. */
export const quoteStatus = (q: Pick<Quote, 'status' | 'validUntil'>, today: string): QuoteStatus =>
  q.status !== 'ACCEPTED' && q.validUntil < today ? 'EXPIRED' : q.status;

export const DEFAULT_QUOTE_TERMS = [
  'Prices are ex-works Kashipur, in Indian Rupees.',
  'GST extra as applicable at the time of dispatch.',
  'Payment: as per agreed credit terms from the date of invoice.',
  'Delivery: within 7–10 days of a confirmed purchase order, subject to stock.',
  'Quantity tolerance ±5%. Weights as per our weighbridge.',
  'Subject to Kashipur jurisdiction.',
].join('\n');
