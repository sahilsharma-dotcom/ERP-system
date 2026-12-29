/**
 * CSV layouts of the Account statement, Day Book and GST registers (ticket 09, story 48).
 * Pure: built from the same objects the screens render, so the file has the screen's rows and totals.
 */
import { amt, balanceText, VOUCHER_TYPE_LABELS } from './components/bits';
import type { Statement } from './service';
import type { DayBook, GstInputRegister, GstRow, RcmRegister } from './registers.service';

export interface CsvTable {
  name: string;
  header: string[];
  lines: string[][];
}

const DOC_LABELS: Record<string, string> = { PB: 'Purchase bill', SIV: 'Self-invoice', INV: 'Tax invoice', SINV: 'Scrap invoice' };
export const docTypeLabel = (t: string): string => VOUCHER_TYPE_LABELS[t] ?? DOC_LABELS[t] ?? t;

/** Fixed two decimals (zeros kept) for register amounts. */
export const money = (n: number): string => n.toFixed(2);

export function statementCsv(s: Statement): CsvTable {
  return {
    name: `statement-${s.account.name}`,
    header: ['Date', 'Voucher type', 'Voucher no.', 'Narration', 'Debit', 'Credit', 'Balance'],
    lines: [
      ['', '', '', 'Opening balance', '', '', balanceText(s.opening)],
      ...s.rows.map((r) => [r.date, docTypeLabel(r.sourceType), r.voucherNo ?? r.sourceId, r.narration ?? '', amt(r.debit), amt(r.credit), balanceText(r.balance)]),
      ['', '', '', 'Closing balance', amt(s.totalDebit), amt(s.totalCredit), balanceText(s.closing)],
    ],
  };
}

export function dayBookCsv(b: DayBook): CsvTable {
  return {
    name: `day-book-${b.date}`,
    header: ['Type', 'No.', 'Party', 'Narration', 'Entry', 'Status', 'Amount'],
    lines: [
      ...b.rows.map((r) => [docTypeLabel(r.type), r.no ?? r.sourceId, r.party ?? '', r.narration ?? '', r.auto ? 'Automatic' : 'Voucher',
        r.cancelled ? 'Cancelled' : 'Posted', money(r.amount)]),
      ['Total', '', '', '', '', '', money(b.total)],
    ],
  };
}

const gstCells = (r: GstRow) => [r.date, docTypeLabel(r.sourceType), r.no ?? '', r.party, r.gstin ?? '', r.billNo, r.billDate,
  money(r.taxable), money(r.cgst), money(r.sgst), money(r.igst)];
const GST_HEAD = ['Date', 'Type', 'Doc no.', 'Party', 'GSTIN', 'Bill no.', 'Bill date', 'Taxable', 'CGST', 'SGST', 'IGST'];

export function gstInputCsv(g: GstInputRegister): CsvTable {
  const t = g.totals;
  return {
    name: `gst-input-register-${g.month}`,
    header: [...GST_HEAD, 'RCM', 'Eligible'],
    lines: [
      ...g.rows.map((r) => [...gstCells(r), r.rcm ? 'Y' : 'N', r.eligible ? 'Y' : 'N']),
      ['Total', '', '', '', '', '', '', money(t.taxable), money(t.cgst), money(t.sgst), money(t.igst), '', ''],
      ['Eligible input credit', '', '', '', '', '', '', '', '', '', money(t.eligibleTax), '', ''],
      ['Not eligible', '', '', '', '', '', '', '', '', '', money(t.ineligibleTax), '', ''],
    ],
  };
}

export function rcmCsv(g: RcmRegister): CsvTable {
  const t = g.totals;
  return {
    name: `rcm-register-${g.month}`,
    header: [...GST_HEAD, 'RCM liability'],
    lines: [
      ...g.rows.map((r) => [...gstCells(r), money(r.tax)]),
      ['Total', '', '', '', '', '', '', money(t.taxable), money(t.cgst), money(t.sgst), money(t.igst), money(t.tax)],
    ],
  };
}
