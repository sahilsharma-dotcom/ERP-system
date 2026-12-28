/**
 * Extra approvals api for the inbox / history screens (S-90 / S-91).
 * The core create/approve/reject lives in `api.approvals` (src/api/core.ts).
 */
import { apiCall } from '@/api/client';
import { listApprovalTypes } from './approval.registry';
import { listApprovals, pendingCount } from './service';
import { countsByType, filterHistory, type HistoryFilter } from './logic';
import type { ApprovalItem } from '@/types';

export interface ApprovalTypeInfo {
  type: string;
  title: string;
  tabLabel: string;
}

export interface Inbox {
  items: ApprovalItem[];
  counts: Record<string, number>;
  total: number;
}

const byDecidedDesc = (a: ApprovalItem, b: ApprovalItem) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '');

export const approvalsUiApi = {
  /** Registered types (for tabs and filters). */
  types: () =>
    apiCall((): ApprovalTypeInfo[] => listApprovalTypes().map((t) => ({ type: t.type, title: t.title, tabLabel: t.tabLabel ?? t.title }))),
  /** Pending items the current role may see, oldest first, with counts per type. */
  inbox: () =>
    apiCall((): Inbox => {
      const items = listApprovals({ status: 'PENDING' });
      return { items, counts: countsByType(items), total: items.length };
    }),
  /** Decided items, newest decision first, filtered. */
  history: (f: HistoryFilter = {}) =>
    apiCall(() => filterHistory(listApprovals({ status: ['APPROVED', 'REJECTED'] }).sort(byDecidedDesc), f)),
  pendingCount: () => apiCall(() => pendingCount()),
};
