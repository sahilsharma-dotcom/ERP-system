/**
 * Holds are approvals (Maharishi parity spec): a document is "on hold" while an approval of a hold type is PENDING for it.
 * Owning modules ask these questions instead of copying a hold status onto their documents.
 */
import { getDb } from '@/store/db';
import type { ApprovalItem } from '@/types';
import { pendingFor } from './service';

/** A kind of hold: its approval type and the type of document it holds (e.g. PAYMENT_HOLD on a BILL). */
export interface HoldKind {
  type: string;
  refType: string;
}

/** Every approval of this hold kind raised for a document, oldest first. */
export const holdsFor = (kind: HoldKind, refId: string): ApprovalItem[] =>
  Object.values(getDb().approvals)
    .filter((a) => a.type === kind.type && a.refType === kind.refType && a.refId === refId)
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt) || a.id.localeCompare(b.id, undefined, { numeric: true }));

/** The latest hold of this kind on a document (any status), if it ever had one. */
export const latestHold = (kind: HoldKind, refId: string): ApprovalItem | undefined => holdsFor(kind, refId).at(-1);

/** The PENDING hold of this kind on a document, if any. */
export const pendingHold = (kind: HoldKind, refId: string): ApprovalItem | undefined => pendingFor(kind.refType, refId, kind.type);

/** Is this document on hold (of this kind)? */
export const isOnHold = (kind: HoldKind, refId: string): boolean => !!pendingHold(kind, refId);
