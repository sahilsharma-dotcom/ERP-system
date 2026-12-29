import type { PlantCode } from '@/types';

export type TaskGroupId = 'vouchers' | 'approvals' | 'payments' | 'holds' | 'weighSlips';

/** One thing to do, linking to its record. Computed, never stored. */
export interface NextTask {
  /** The record's id (voucher, approval, bill, weigh slip). */
  id: string;
  title: string;
  detail?: string;
  link: string;
  tone?: 'bad' | 'warn' | 'info' | 'neutral';
  /** When it became a task (sort key), ISO or YYYY-MM-DD. */
  at?: string;
}

export interface TaskGroup {
  id: TaskGroupId;
  label: string;
  items: NextTask[];
}

export interface SummaryPart {
  id: 'trucks' | 'expenses' | 'payments' | 'approvals';
  label: string;
  text: string;
  /** Source screen. */
  link?: string;
}

/** The Plant Head's morning summary, written once per day per plant by the sweep (stored in kv). */
export interface MorningSummary {
  plant: PlantCode;
  /** The day it is for (IST). */
  date: string;
  /** The day the truck and expense figures cover. */
  yesterday: string;
  generatedAt: string;
  trucks: number;
  netKg: number;
  expenseCount: number;
  expenseTotal: number;
  dueTodayCount: number;
  dueTodayAmount: number;
  overdueCount: number;
  overdueAmount: number;
  approvalsWaiting: number;
  parts: SummaryPart[];
}
