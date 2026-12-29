/**
 * Smart defaults and the mistake catcher on the Direct expense (ticket 19, stories 78–79).
 * Pure rules over the party's past vouchers: no store access, no AI.
 */
import { formatINR } from '@/lib/format';
import { stateFromGSTIN, stateName } from '@/lib/gstin';
import { round2 } from '@/lib/gst';
import type { CostAllocationInput, Voucher } from './types';

/** What a new voucher for this party starts with. Fields left out are not suggested. */
export interface SmartDefaults {
  source: 'HISTORY';
  /** The voucher the defaults come from. */
  voucherId: string;
  voucherNo?: string;
  debitAccountId?: string;
  hsnSac?: string;
  gstRate?: number;
  /** Always as a % split, so it fits a bill of any size. */
  costAllocation?: CostAllocationInput;
}

/** Posted DE vouchers of one party, newest first (Doc Date, then time of posting). */
export function partyHistory(vouchers: Voucher[], partyId: string): Voucher[] {
  return vouchers
    .filter((v) => v.type === 'DE' && v.status === 'POSTED' && v.expense?.billFrom.partyId === partyId)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.postedAt ?? '').localeCompare(a.postedAt ?? ''));
}

/** A voucher's cost split as percentages (2 decimals; the last line takes the remainder so it totals 100). */
function asPctSplit(v: Voucher): CostAllocationInput | undefined {
  const a = v.costAllocation;
  if (!a?.lines.length) return undefined;
  if (a.mode === 'PCT') return { mode: 'PCT', lines: a.lines.map((l) => ({ costCentreId: l.costCentreId, value: l.value })) };
  const total = a.lines.reduce((s, l) => s + l.amount, 0);
  if (!(total > 0)) return undefined;
  const lines = a.lines.map((l) => ({ costCentreId: l.costCentreId, value: round2((l.amount / total) * 100) }));
  const head = lines.slice(0, -1).reduce((s, l) => s + Math.round(l.value * 100), 0);
  lines[lines.length - 1].value = (10000 - head) / 100;
  return { mode: 'PCT', lines };
}

/**
 * Defaults from the most recent posted voucher in `history` (newest first): Debit A/c, HSN/SAC and GST rate of
 * its first line, and its cost-centre split. Inactive accounts and cost centres are not suggested.
 */
export function smartDefaults(history: Voucher[], active: { accounts: Set<string>; costCentres: Set<string> }): SmartDefaults | undefined {
  const last = history[0];
  const x = last?.expense;
  if (!x) return undefined;
  const first = x.lines[0];
  const split = asPctSplit(last);
  const d: SmartDefaults = {
    source: 'HISTORY', voucherId: last.id, voucherNo: last.no,
    debitAccountId: active.accounts.has(x.debitAccountId) ? x.debitAccountId : undefined,
    hsnSac: first?.hsnSac || undefined,
    gstRate: first?.gstRate,
    costAllocation: split && split.lines.every((l) => active.costCentres.has(l.costCentreId)) ? split : undefined,
  };
  for (const k of Object.keys(d) as (keyof SmartDefaults)[]) if (d[k] === undefined) delete d[k];
  return d;
}

/** The party's usual bill: median net amount of its last 12 posted vouchers. */
export function usualNet(history: Voucher[]): number | undefined {
  const nets = history.slice(0, 12).map((v) => v.expense?.totals.net).filter((n): n is number => Number.isFinite(n)).sort((a, b) => a - b);
  if (!nets.length) return undefined;
  const mid = Math.floor(nets.length / 2);
  return round2(nets.length % 2 ? nets[mid] : (nets[mid - 1] + nets[mid]) / 2);
}

export type MistakeCode = 'AMOUNT_UNUSUAL' | 'BILL_DATE_FUTURE' | 'BILL_DATE_OLD' | 'GSTIN_STATE_MISMATCH';

/** A warning shown inline next to `field`. Never blocks saving. */
export interface MistakeWarning {
  code: MistakeCode;
  field: 'net' | 'billDate' | 'partyId';
  message: string;
}

export const UNUSUAL_FACTOR = 10;
export const OLD_BILL_MONTHS = 6;

/** YYYY-MM-DD `n` calendar months before `date` (end-of-month clamped). */
export function monthsBefore(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const total = y * 12 + (m - 1) - n;
  const yy = Math.floor(total / 12);
  const mm = total % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface MistakeInput {
  /** Net amount of the voucher being keyed. */
  net: number;
  /** Bill Date, YYYY-MM-DD. */
  billDate?: string;
  /** Today, YYYY-MM-DD (IST). */
  today: string;
  /** The party's usual net amount (undefined = no history). */
  usualNet?: number;
  gstin?: string;
  /** State code of the party's billing address. */
  addressStateCode?: string;
}

/** The mistake catcher: amount 10× the party's usual, Bill Date in the future or over 6 months old, GSTIN state ≠ address state. */
export function mistakeWarnings(i: MistakeInput): MistakeWarning[] {
  const out: MistakeWarning[] = [];
  if (i.usualNet && i.usualNet > 0 && i.net >= UNUSUAL_FACTOR * i.usualNet) {
    out.push({ code: 'AMOUNT_UNUSUAL', field: 'net', message: `${formatINR(i.net)} is over ${UNUSUAL_FACTOR}× this party's usual bill of ${formatINR(i.usualNet)}. Check the rate and quantity.` });
  }
  if (i.billDate && /^\d{4}-\d{2}-\d{2}$/.test(i.billDate)) {
    if (i.billDate > i.today) {
      out.push({ code: 'BILL_DATE_FUTURE', field: 'billDate', message: 'Bill Date is in the future.' });
    } else if (i.billDate < monthsBefore(i.today, OLD_BILL_MONTHS)) {
      out.push({ code: 'BILL_DATE_OLD', field: 'billDate', message: `Bill Date is more than ${OLD_BILL_MONTHS} months old.` });
    }
  }
  const g = i.gstin ? stateFromGSTIN(i.gstin) : null;
  if (g && i.addressStateCode && g.code !== i.addressStateCode) {
    out.push({ code: 'GSTIN_STATE_MISMATCH', field: 'partyId', message: `GSTIN is from ${g.name} (${g.code}) but the address is in ${stateName(i.addressStateCode)} (${i.addressStateCode}).` });
  }
  return out;
}
