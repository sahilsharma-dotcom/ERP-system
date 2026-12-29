/** Pure period rules for recurring vouchers (ticket 18). Months are YYYY-MM, dates YYYY-MM-DD (IST). */
import type { RecurringFrequency } from './recurring.types';

export const FREQUENCY_STEP: Record<RecurringFrequency, number> = { MONTHLY: 1, QUARTERLY: 3 };

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** The due date of a period: `day` of that month, or its last day when the month is shorter. */
export function dueDate(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

/** First period whose due date is on or after `today`. */
export function firstPeriodFrom(today: string, day: number): string {
  const ym = today.slice(0, 7);
  return dueDate(ym, day) >= today ? ym : addMonths(ym, 1);
}

export interface PeriodSchedule {
  frequency: RecurringFrequency;
  day: number;
  startMonth: string;
  activeFrom?: string;
}

/** Every period due by `today` (oldest first), excluding those due before `activeFrom`. */
export function periodsDue(s: PeriodSchedule, today: string): { period: string; due: string }[] {
  const out: { period: string; due: string }[] = [];
  for (let p = s.startMonth; ; p = addMonths(p, FREQUENCY_STEP[s.frequency])) {
    const due = dueDate(p, s.day);
    if (due > today) break;
    if (!s.activeFrom || due >= s.activeFrom) out.push({ period: p, due });
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 2026" */
export const periodLabel = (ym: string): string => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
