/** Pure rules for My Next Tasks, payment due alerts and the morning summary (ticket 21). */
import { daysBetween } from '@/lib/time';
import { formatINR, formatMT, formatNumber } from '@/lib/format';
import type { MorningSummary } from './types';

export type PaymentDueBucket = 'OVERDUE' | 'DUE_SOON';

/** Overdue once past the due date; due soon from `daysAhead` days before it (inclusive); else not due. */
export function paymentDueBucket(dueDate: string, today: string, daysAhead: number): PaymentDueBucket | null {
  if (dueDate < today) return 'OVERDUE';
  return daysBetween(today, dueDate) <= daysAhead ? 'DUE_SOON' : null;
}

/** "Overdue by 2 days", "Due today", "Due tomorrow", "Due in 3 days". */
export function dueText(dueDate: string, today: string): string {
  const d = daysBetween(today, dueDate);
  if (d < 0) return `Overdue by ${-d} day${d === -1 ? '' : 's'}`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** The fixed template for each part of the morning summary (no AI wording). */
export function summaryLines(s: Omit<MorningSummary, 'parts'>): { trucks: string; expenses: string; payments: string; approvals: string } {
  const overdue = s.overdueCount ? `; ${plural(s.overdueCount, 'bill')} overdue, ${formatINR(s.overdueAmount)}` : '';
  return {
    trucks: `${plural(s.trucks, 'truck')} weighed, ${formatMT(s.netKg)} net`,
    expenses: s.expenseCount ? `${plural(s.expenseCount, 'expense voucher')} booked, ${formatINR(s.expenseTotal)}` : 'No expenses booked',
    payments: `${s.dueTodayCount ? `${plural(s.dueTodayCount, 'bill')}, ${formatINR(s.dueTodayAmount)}` : 'None'}${overdue}`,
    approvals: s.approvalsWaiting ? `${plural(s.approvalsWaiting, 'approval')} waiting` : 'None waiting',
  };
}

/** The outbox message body: one line per part. */
export const summaryBody = (s: MorningSummary): string =>
  [`Good morning. Summary for ${s.plant}, ${s.date}:`, ...s.parts.map((p) => `${p.label}: ${p.text}`)].join('\n');
