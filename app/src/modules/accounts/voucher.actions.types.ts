// Voucher actions (Maharishi parity ticket 05): attachments, cancellation, Debit/Credit notes.
// Kept out of types.ts (a shared hotspot) by augmenting the Voucher interface here.
import type { RoleCode } from '@/types';

/** A scanned bill attached to a voucher. Only the file's name and size are recorded (no storage). */
export interface VoucherAttachment {
  id: string;
  fileName: string;
  /** Bytes. */
  size: number;
  uploadedBy: RoleCode;
  uploadedAt: string;
}

/** Why and when a posted voucher was cancelled. Its postings stay; reversing postings were written. */
export interface VoucherCancellation {
  reason: string;
  by: RoleCode;
  at: string;
}

export type NoteType = 'DBN' | 'CRN';

declare module './types' {
  interface Voucher {
    attachments?: VoucherAttachment[];
    cancelled?: VoucherCancellation;
  }
}
