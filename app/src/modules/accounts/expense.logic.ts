/**
 * Pure rules of the Direct expense voucher (ticket 02): line amounts, GST split, RCM, Input Y/N and the
 * double entry they produce. No store access; screens use it for the live Item Total.
 */
import { gstSplit, round2 } from '@/lib/gst';
import type { ExpenseInputType, ExpenseLine, ExpenseLineInput, ExpenseTotals } from './types';

const num = (n: number | undefined) => (Number.isFinite(n) ? (n as number) : 0);
const sum = (xs: number[]) => round2(xs.reduce((s, x) => s + x, 0));

/**
 * One line. Amount = Bill Qty × Rate; Disc % comes off the amount; Pack % is charged on the amount after
 * discount; taxable = amount − discount + packing. CGST+SGST when the party's state is the plant's, else IGST.
 * Input = Y only counts when the voucher's input type is GST Input.
 */
export function computeExpenseLine(l: ExpenseLineInput, partyState: string, plantState: string, inputType: ExpenseInputType): ExpenseLine {
  const amount = round2(num(l.billQty) * num(l.rate));
  const discAmt = round2((amount * num(l.discPct)) / 100);
  const packAmt = round2(((amount - discAmt) * num(l.packPct)) / 100);
  const taxable = round2(amount - discAmt + packAmt);
  const split = gstSplit(taxable, num(l.gstRate), partyState, plantState);
  return {
    ...l,
    input: inputType === 'GST_INPUT' && l.input,
    amount, discAmt, packAmt, taxable,
    taxType: partyState === plantState ? 'CGST_SGST' : 'IGST',
    cgst: split.cgst, sgst: split.sgst, igst: split.igst, tax: split.total,
  };
}

/** The Item Total tab: taxable value, each tax, RCM liability, input credit and the net amount. */
export function expenseTotals(lines: ExpenseLine[]): ExpenseTotals {
  const taxable = sum(lines.map((l) => l.taxable));
  return {
    taxable,
    cgst: sum(lines.map((l) => l.cgst)),
    sgst: sum(lines.map((l) => l.sgst)),
    igst: sum(lines.map((l) => l.igst)),
    rcmLiability: sum(lines.filter((l) => l.rcm).map((l) => l.tax)),
    inputCredit: sum(lines.filter((l) => l.input).map((l) => l.tax)),
    net: round2(taxable + sum(lines.filter((l) => !l.rcm).map((l) => l.tax))),
  };
}

export function computeExpense(lines: ExpenseLineInput[], partyState: string, plantState: string, inputType: ExpenseInputType) {
  const computed = lines.map((l) => computeExpenseLine(l, partyState, plantState, inputType));
  return { lines: computed, totals: expenseTotals(computed) };
}

export interface ExpenseAccounts {
  debit: string;
  credit: string;
  cgstIn: string;
  sgstIn: string;
  igstIn: string;
  rcmPayable: string;
}

/**
 * The double entry of a Direct expense:
 * Dr Debit A/c (taxable + tax of Input = N lines), Dr CGST/SGST/IGST Input (Input = Y lines),
 * Cr Credit A/c (net), Cr RCM Payable (tax of RCM lines). Zero entries are left out.
 */
export function expenseEntries(lines: ExpenseLine[], acc: ExpenseAccounts, narration?: string): { accountId: string; debit?: number; credit?: number; narration?: string }[] {
  const t = expenseTotals(lines);
  const input = lines.filter((l) => l.input);
  const entries = [
    { accountId: acc.debit, debit: round2(t.taxable + sum(lines.filter((l) => !l.input).map((l) => l.tax))) },
    { accountId: acc.cgstIn, debit: sum(input.map((l) => l.cgst)) },
    { accountId: acc.sgstIn, debit: sum(input.map((l) => l.sgst)) },
    { accountId: acc.igstIn, debit: sum(input.map((l) => l.igst)) },
    { accountId: acc.credit, credit: t.net },
    { accountId: acc.rcmPayable, credit: t.rcmLiability },
  ];
  return entries.filter((e) => (e.debit ?? 0) > 0 || (e.credit ?? 0) > 0).map((e) => ({ ...e, narration }));
}
