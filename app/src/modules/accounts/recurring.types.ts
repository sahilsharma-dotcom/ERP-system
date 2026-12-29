import type { PlantCode, RoleCode } from '@/types';
import type { ExpenseInputType, ExpenseLineInput } from './types';

export type RecurringFrequency = 'MONTHLY' | 'QUARTERLY';
export type RecurringStatus = 'ACTIVE' | 'PAUSED' | 'ENDED';

/**
 * A recurring voucher (ticket 18, story 76): a Direct expense template (rent, electricity, security contract)
 * that the automation sweep drafts as an Open voucher on each due date. Master data: survives Fresh start.
 */
export interface RecurringVoucher {
  id: string;
  plant: PlantCode;
  name: string;
  frequency: RecurringFrequency;
  /** Day of month the voucher falls due (1–31; short months use their last day). */
  day: number;
  /** First period, YYYY-MM. Quarterly periods run every 3 months from here. */
  startMonth: string;
  status: RecurringStatus;
  /** Periods before this date (YYYY-MM-DD) are not drafted: set on resume so a pause skips its periods. */
  activeFrom?: string;
  endedOn?: string;
  /** The Direct expense it was set up from. */
  sourceVoucherId?: string;
  // Template (Bill No and Bill Date are per bill, so not kept).
  partyId: string;
  shipFromPartyId?: string;
  debitAccountId: string;
  creditAccountId: string;
  inputType: ExpenseInputType;
  lines: ExpenseLineInput[];
  narration?: string;
  /** Any other details the source voucher carried (e.g. cost allocation), copied onto each draft as they were. */
  carry?: { voucher?: Record<string, unknown>; expense?: Record<string, unknown> };
  /** Period (YYYY-MM) to the voucher drafted for it. The source of truth for "drafted once per period". */
  drafts: Record<string, string>;
  createdBy: RoleCode;
  createdAt: string;
}
