// Voucher actions (ticket 05). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as a from './voucher.actions.service';

export const voucherActionsApi = {
  /** Delete an Open voucher. Posted vouchers can only be cancelled. */
  deleteVoucher: (id: string) => apiCall(() => a.deleteVoucher(id)),
  /** Cancel a Posted voucher with a reason: writes reversing postings, deletes nothing. */
  cancelVoucher: (id: string, reason: string) => apiCall(() => a.cancelVoucher(id, reason)),
  /** Raise a Debit (DBN) or Credit (CRN) note against a Posted voucher: posts the reverse direction, capped at the amount left. */
  raiseNote: (originalId: string, input: a.NoteInput) => apiCall(() => a.raiseNote(originalId, input)),
  /** Cr/Dr Note tab: the voucher's notes, their posted total and its net amount after notes. */
  notesOf: (id: string) => apiCall(() => a.notesOf(id)),
  /** Record a scanned bill (file name, size, uploader; no storage). */
  addAttachment: (voucherId: string, input: a.AttachmentInput) => apiCall(() => a.addAttachment(voucherId, input)),
  /** Remove an attachment while the voucher is Open. */
  removeAttachment: (voucherId: string, attachmentId: string) => apiCall(() => a.removeAttachment(voucherId, attachmentId)),
  /** Copy From: a party's earlier Direct expenses (not cancelled), newest first. */
  copyCandidates: (partyId: string) => apiCall(() => a.copyCandidates(partyId)),
  /** Copy From: a new-voucher template (lines, accounts, other details), without Doc No, Bill No or dates. */
  copyFrom: (sourceId: string) => apiCall(() => a.copyFrom(sourceId)),
};
