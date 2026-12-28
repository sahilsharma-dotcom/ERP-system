/** Scrap receipt status machine (E1, owned by S-10; later stories add transitions here). */
import { InvalidTransitionError } from '@/lib/errors';
import type { ScrapReceiptStatus } from '@/types';

export const STATUS_ORDER: ScrapReceiptStatus[] = [
  'AT_GATE', 'WEIGHED_GROSS', 'UNLOADED', 'WEIGHED_TARE', 'SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED', 'APPROVED', 'BILLED', 'PAID',
];

/** The forward lifecycle (TC-E1-SM-01). */
const FORWARD: Record<ScrapReceiptStatus, ScrapReceiptStatus[]> = {
  AT_GATE: ['WEIGHED_GROSS'],
  WEIGHED_GROSS: ['UNLOADED'],
  UNLOADED: ['WEIGHED_TARE'],
  WEIGHED_TARE: ['SORTED'],
  SORTED: ['DEDUCTED'],
  DEDUCTED: ['RATE_PENDING_APPROVAL'],
  RATE_PENDING_APPROVAL: ['APPROVED', 'REJECTED'],
  REJECTED: ['RATE_PENDING_APPROVAL'],
  APPROVED: ['BILLED'],
  BILLED: ['PAID'],
  PAID: [],
};

/** Strict lifecycle check: only the listed forward transitions. */
export const canTransition = (from: ScrapReceiptStatus, to: ScrapReceiptStatus): boolean => FORWARD[from]?.includes(to) ?? false;

/** Statuses where sorting / deductions may be (re)done before approval (S-12 AC5). */
export const EDITABLE_BEFORE_APPROVAL: ScrapReceiptStatus[] = ['SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED'];
/** After approval the commercial data is frozen. */
export const LOCKED: ScrapReceiptStatus[] = ['APPROVED', 'BILLED', 'PAID'];

export const isLocked = (s: ScrapReceiptStatus): boolean => LOCKED.includes(s);

/** Rework (going back to SORTED / DEDUCTED) from a later pre-approval step. */
export function canRework(from: ScrapReceiptStatus, to: 'SORTED' | 'DEDUCTED'): boolean {
  if (to === 'SORTED') return EDITABLE_BEFORE_APPROVAL.includes(from);
  return ['DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED'].includes(from);
}

export function assertTransition(from: ScrapReceiptStatus, to: ScrapReceiptStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(`Cannot move a receipt from ${from} to ${to}`, { from, to });
}

/** Stepper (S-12 AC1): Gate → Weighment → Sorting → Deductions → Rate → Approval → GRN → Bill. */
export const RECEIPT_STEPS = ['Gate', 'Weighment', 'Sorting', 'Deductions', 'Rate', 'Approval', 'GRN', 'Bill'] as const;

/** 1-based current step for a status; 9 = all done. */
export function currentStep(s: ScrapReceiptStatus): number {
  switch (s) {
    case 'AT_GATE':
    case 'WEIGHED_GROSS':
    case 'UNLOADED':
      return 2;
    case 'WEIGHED_TARE':
      return 3;
    case 'SORTED':
      return 4;
    case 'DEDUCTED':
    case 'REJECTED':
      return 5;
    case 'RATE_PENDING_APPROVAL':
      return 6;
    case 'APPROVED':
      return 8;
    default:
      return 9;
  }
}
