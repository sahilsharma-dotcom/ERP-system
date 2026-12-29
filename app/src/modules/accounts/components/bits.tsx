import { formatNumber } from '@/lib/format';
import type { AccountHead } from '../types';

/** Debit-positive balance as "1,000.00 Dr" / "250.00 Cr" / "0.00". */
export function balanceText(n: number): string {
  if (Math.abs(n) < 0.005) return '0.00';
  return `${formatNumber(Math.abs(n), 2)} ${n > 0 ? 'Dr' : 'Cr'}`;
}

/** Amount or blank. */
export const amt = (n: number): string => (n ? formatNumber(n, 2) : '');

export const HEAD_LABELS: Record<AccountHead, string> = {
  EXPENSES: 'Expenses',
  INCOME: 'Income',
  ASSETS: 'Assets',
  LIABILITIES: 'Liabilities',
  BANK_CASH: 'Bank & Cash',
  DUTIES_TAXES: 'Duties & Taxes',
  SUNDRY_DEBTORS: 'Sundry Debtors',
  SUNDRY_CREDITORS: 'Sundry Creditors',
};

export const VOUCHER_TYPE_LABELS: Record<string, string> = {
  JV: 'Journal', DE: 'Direct expense', PV: 'Payment', RV: 'Receipt', DBN: 'Debit note', CRN: 'Credit note',
};
