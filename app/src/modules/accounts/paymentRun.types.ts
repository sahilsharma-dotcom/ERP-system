// Payment run (Maharishi parity ticket 17, stories 68–69).
import type { ApprovalStatus, PaymentMode, PlantCode, RoleCode } from '@/types';
import type { PayableType } from './types';

/**
 * OPEN: vouchers drafted (Open), the Accountant posts the run. PENDING_APPROVAL: over the threshold, vouchers wait
 * for the Plant Head. POSTED: every voucher posted. REJECTED: the Plant Head refused it; its drafts were removed.
 */
export type PaymentRunStatus = 'OPEN' | 'PENDING_APPROVAL' | 'POSTED' | 'REJECTED';

/** One party's share of a run (kept after rejection, when its draft voucher is gone). */
export interface PaymentRunParty {
  partyId: string;
  partyName: string;
  amount: number;
  bills: { type: PayableType; id: string; no: string; dueDate: string; amount: number }[];
  voucherId?: string;
}

export interface PaymentRun {
  id: string;
  plant: PlantCode;
  no: string;
  /** Bills due on or before this date (YYYY-MM-DD) were offered. */
  dueBy: string;
  /** Voucher date. */
  date: string;
  mode: PaymentMode;
  /** Reference on every voucher; the run number when none was given. */
  reference: string;
  accountId?: string;
  total: number;
  /** The plant's threshold when the run was made. */
  threshold: number;
  status: PaymentRunStatus;
  parties: PaymentRunParty[];
  /** Draft (then posted) Payment vouchers, one per party. Empty after rejection. */
  voucherIds: string[];
  createdBy: RoleCode;
  createdAt: string;
  postedAt?: string;
  approval?: { id: string; status: ApprovalStatus; reason?: string };
}
