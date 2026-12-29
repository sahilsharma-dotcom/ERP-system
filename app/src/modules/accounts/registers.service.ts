/**
 * Day Book, GST input register and RCM register (Maharishi parity ticket 09, stories 45–47).
 * All computed on read, nothing stored. Cancelled vouchers: the Day Book shows them flagged `cancelled`
 * (struck through, zero effect on totals); the GST registers leave them out.
 */
import { ValidationError } from '@/lib/errors';
import { getDb } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { PurchaseBill } from '@/types';
import { ACCOUNTS_ROLES } from './service';
import { sourceLink } from './sourceLinks';
import type { Posting, Voucher } from './types';
import { paise } from '@/lib/money';

const rupees = (p: number) => p / 100;
const sumOf = <T>(xs: T[], f: (x: T) => number) => rupees(xs.reduce((s, x) => s + paise(f(x)), 0));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const PARTY_PREFIX = 'party:';
const srcKey = (type: string, id: string) => `${type}:${id}`;

/** Postings of the active plant (tolerates an old persisted state without the collection). */
const plantPostings = (plant: string): Posting[] => Object.values(getDb().postings ?? {}).filter((p) => p.plant === plant);

/** Writing order of each source document (its first posting's seq), for stable register order. */
function firstSeq(postings: Posting[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of postings) {
    const k = srcKey(p.source.type, p.source.id);
    if (!m.has(k) || p.seq < m.get(k)!) m.set(k, p.seq);
  }
  return m;
}

/** Is the source document cancelled? Vouchers by status; sales invoices by their own status. */
function isCancelled(type: string, id: string): boolean {
  const db = getDb();
  const v = db.vouchers?.[id];
  if (v) return v.status === 'CANCELLED';
  if (type === 'INV' || type === 'SINV') return db.invoices?.[id]?.status === 'CANCELLED';
  return false;
}

/** Every account's debits equal its credits: an entry and its full reversal. */
const netsToZero = (ps: Posting[]) => {
  const by = new Map<string, number>();
  for (const p of ps) by.set(p.accountId, (by.get(p.accountId) ?? 0) + paise(p.debit) - paise(p.credit));
  return [...by.values()].every((x) => x === 0);
};

const partyName = (partyId: string | undefined) => (partyId ? getDb().parties[partyId]?.name : undefined);

// ───────────────────────────── Day Book ─────────────────────────────

export interface DayBookRow {
  /** Source key `type:id`. */
  key: string;
  date: string;
  /** Voucher or document type: JV, DE, PV, RV, DBN, CRN, PB, SIV, INV, SINV... */
  type: string;
  sourceId: string;
  no?: string;
  party?: string;
  narration?: string;
  /** Total debits of the entry. */
  amount: number;
  /** Raised automatically from another document (bill, invoice, recorded payment), not entered as a voucher. */
  auto: boolean;
  /** Shown struck through; excluded from the total. */
  cancelled: boolean;
  href?: string;
}

export interface DayBook {
  date: string;
  rows: DayBookRow[];
  /** Sum of amounts of rows that are not cancelled. */
  total: number;
}

/** Every voucher and automatic posting of a date, in writing order. */
export function dayBook(date: string): DayBook {
  requireRole(...ACCOUNTS_ROLES);
  if (!date || !DATE_RE.test(date)) throw new ValidationError('Pick a date', { field: 'date' });
  const plant = activePlant();
  const db = getDb();
  const groups = new Map<string, Posting[]>();
  for (const p of plantPostings(plant).filter((x) => x.date === date).sort((a, b) => a.seq - b.seq)) {
    const k = srcKey(p.source.type, p.source.id);
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const rows: DayBookRow[] = [...groups.entries()].map(([key, ps]) => {
    const { type, id, no } = ps[0].source;
    const v: Voucher | undefined = db.vouchers?.[id];
    const cancelled = isCancelled(type, id);
    const partyId = (v?.expense?.billFrom.partyId) ?? ps.find((p) => p.accountId.startsWith(PARTY_PREFIX))?.accountId.slice(PARTY_PREFIX.length);
    let amount = v ? sumOf(v.lines, (l) => l.debit) : sumOf(ps, (p) => p.debit);
    // A same-day reversal under the same source nets every account to zero: show the original amount once.
    if (!v && cancelled && netsToZero(ps)) amount = rupees(Math.round(paise(amount) / 2));
    return {
      key, date, type, sourceId: id, no: no ?? v?.no, party: partyName(partyId) ?? v?.expense?.billFrom.name,
      narration: v?.narration ?? ps[0].narration, amount, auto: !v || !!v.origin, cancelled, href: sourceLink(type, id),
    };
  });
  return { date, rows, total: sumOf(rows.filter((r) => !r.cancelled), (r) => r.amount) };
}

// ───────────────────────────── GST registers ─────────────────────────────

export interface GstRow {
  key: string;
  /** Doc date (books date). */
  date: string;
  sourceType: 'PB' | 'SIV' | 'DE';
  sourceId: string;
  /** Our document number. */
  no?: string;
  party: string;
  gstin?: string;
  /** Vendor's bill number and date (our number for a Self-invoice). */
  billNo: string;
  billDate: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  /** cgst + sgst + igst. */
  tax: number;
  rcm: boolean;
  /** Input credit claimable (Input = Y). */
  eligible: boolean;
  href?: string;
}

export interface GstInputTotals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  /** Input credit booked: equals the month's debits to CGST/SGST/IGST Input. */
  eligibleTax: number;
  ineligibleTax: number;
  /** Tax under reverse charge. */
  rcmTax: number;
}

export interface GstInputRegister {
  month: string;
  rows: GstRow[];
  totals: GstInputTotals;
}

export interface RcmRegister {
  month: string;
  rows: GstRow[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; tax: number };
}

const billSource = (b: PurchaseBill): 'PB' | 'SIV' => (b.kind === 'SELF_INVOICE' ? 'SIV' : 'PB');

function assertMonth(month: string) {
  if (!month || !MONTH_RE.test(month)) throw new ValidationError('Pick a month', { field: 'month' });
}

function billRow(b: PurchaseBill): GstRow {
  const type = billSource(b);
  const party = getDb().parties[b.supplierId];
  return {
    key: srcKey(type, b.id), date: b.date, sourceType: type, sourceId: b.id, no: b.billNo, party: party?.name ?? b.supplierId,
    gstin: party?.gstin || undefined, billNo: b.supplierInvoiceNo ?? b.billNo, billDate: b.supplierInvoiceDate ?? b.date,
    taxable: b.taxable, cgst: b.cgst, sgst: b.sgst, igst: b.igst, tax: sumOf([b.cgst, b.sgst, b.igst], (x) => x),
    rcm: b.rcm, eligible: true, href: sourceLink(type, b.id),
  };
}

/** A posted Direct expense as register rows, one per (RCM, Input) combination of its lines. */
function expenseRows(v: Voucher, only?: (l: { rcm: boolean; input: boolean }) => boolean): GstRow[] {
  const x = v.expense!;
  const groups = new Map<string, typeof x.lines>();
  for (const l of x.lines.filter((l) => !only || only(l))) {
    const k = `${l.rcm ? 'R' : ''}${l.input ? 'I' : 'N'}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  return [...groups.entries()].map(([k, ls]) => ({
    key: `${srcKey('DE', v.id)}:${k}`, date: v.date, sourceType: 'DE', sourceId: v.id, no: v.no, party: x.billFrom.name, gstin: x.billFrom.gstin,
    billNo: x.billNo, billDate: x.billDate, taxable: sumOf(ls, (l) => l.taxable), cgst: sumOf(ls, (l) => l.cgst), sgst: sumOf(ls, (l) => l.sgst),
    igst: sumOf(ls, (l) => l.igst), tax: sumOf(ls, (l) => l.tax), rcm: ls[0].rcm, eligible: ls[0].input, href: sourceLink('DE', v.id),
  }));
}

/** Bills and posted Direct expenses of the plant dated in the month, in writing order. */
function monthRows(month: string, opts: { rcmOnly: boolean }): GstRow[] {
  const plant = activePlant();
  const db = getDb();
  const order = firstSeq(plantPostings(plant));
  const inMonth = (d: string) => d.startsWith(`${month}-`);
  const bills = Object.values(db.bills ?? {})
    .filter((b) => b.plant === plant && inMonth(b.date) && (!opts.rcmOnly || b.rcm))
    .map(billRow);
  const expenses = Object.values(db.vouchers ?? {})
    .filter((v) => v.plant === plant && v.type === 'DE' && v.status === 'POSTED' && v.expense && inMonth(v.date))
    .flatMap((v) => expenseRows(v, opts.rcmOnly ? (l) => l.rcm : undefined));
  const seq = (r: GstRow) => order.get(srcKey(r.sourceType, r.sourceId)) ?? Number.MAX_SAFE_INTEGER;
  return [...bills, ...expenses]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.date.localeCompare(b.r.date) || seq(a.r) - seq(b.r) || a.i - b.i)
    .map(({ r }) => r);
}

/** GST input register for a month (YYYY-MM): Purchase bills, Self-invoices and Direct expenses. */
export function gstInputRegister(month: string): GstInputRegister {
  requireRole(...ACCOUNTS_ROLES);
  assertMonth(month);
  const rows = monthRows(month, { rcmOnly: false });
  return {
    month, rows,
    totals: {
      taxable: sumOf(rows, (r) => r.taxable), cgst: sumOf(rows, (r) => r.cgst), sgst: sumOf(rows, (r) => r.sgst), igst: sumOf(rows, (r) => r.igst),
      tax: sumOf(rows, (r) => r.tax),
      eligibleTax: sumOf(rows.filter((r) => r.eligible), (r) => r.tax),
      ineligibleTax: sumOf(rows.filter((r) => !r.eligible), (r) => r.tax),
      rcmTax: sumOf(rows.filter((r) => r.rcm), (r) => r.tax),
    },
  };
}

/** RCM liability register for a month: Self-invoices and the RCM lines of Direct expenses. Total = RCM Payable credited in the month. */
export function rcmRegister(month: string): RcmRegister {
  requireRole(...ACCOUNTS_ROLES);
  assertMonth(month);
  const rows = monthRows(month, { rcmOnly: true });
  return {
    month, rows,
    totals: { taxable: sumOf(rows, (r) => r.taxable), cgst: sumOf(rows, (r) => r.cgst), sgst: sumOf(rows, (r) => r.sgst), igst: sumOf(rows, (r) => r.igst), tax: sumOf(rows, (r) => r.tax) },
  };
}
