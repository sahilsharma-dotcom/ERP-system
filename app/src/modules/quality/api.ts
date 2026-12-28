// Owned by the quality lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import type { QcDecision, QcStatus } from '@/types';
import * as s from './service';

export const qualityApi = {
  /** QC queue, oldest first (default: PENDING). */
  queue: (status?: QcStatus[]) => apiCall(() => s.qcQueue(status)),
  pendingCount: () => apiCall(() => s.pendingCount()),
  recent: (limit?: number) => apiCall(() => s.recentDecisions(limit)),
  decide: (lotId: string, decision: QcDecision, remarks: string, failAction?: s.FailAction) => apiCall(() => s.qcDecide(lotId, decision, remarks, failAction)),
};
