/**
 * Holds are approvals (Maharishi parity spec): a document is "on hold" while an approval of a hold type is PENDING for it.
 * Owning modules ask these questions instead of copying a hold status onto their documents.
 */
import { getDb } from '@/store/db';
import type { ApprovalItem } from '@/types';

/** Every approval of `type` raised for a document, oldest first. */
export const holdsFor = (type: string, refType: string, refId: string): ApprovalItem[] =>
  Object.values(getDb().approvals)
    .filter((a) => a.type === type && a.refType === refType && a.refId === refId)
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt) || a.id.localeCompare(b.id, undefined, { numeric: true }));

/** The PENDING hold of `type` on a document, if any. */
export const pendingHold = (type: string, refType: string, refId: string): ApprovalItem | undefined =>
  holdsFor(type, refType, refId).find((a) => a.status === 'PENDING');

/** Is this document on hold (of `type`)? */
export const isOnHold = (type: string, refType: string, refId: string): boolean => !!pendingHold(type, refType, refId);
