/**
 * Holds for My Next Tasks (ticket 21). A hold is a PENDING approval of a registered hold type
 * (weight hold, ticket 14; payment hold, ticket 17). The owning ticket registers its type here,
 * naming the roles who resolve it and the record a task links to.
 */
import { createRegistry } from '@/lib/registry';
import type { ApprovalItem, RoleCode } from '@/types';

export interface HoldType {
  approvalType: string;
  /** Roles whose task list shows the hold. */
  roles: RoleCode[];
  /** The held record, e.g. `/procurement/bills/<id>`. Default: the approval in the inbox. */
  link?: (a: ApprovalItem) => string;
}

const reg = createRegistry<HoldType & { id: string }>('hold type');

export const registerHoldType = (h: HoldType): HoldType => reg.register({ ...h, id: h.approvalType });
export const getHoldType = (approvalType: string): HoldType | undefined => reg.get(approvalType);
/** Test-only. */
export const __unregisterHoldType = (approvalType: string) => reg.unregister(approvalType);
