/** `api.tasks` (ticket 21): My Next Tasks and the Plant Head's morning summary. */
import { apiCall } from '@/api/client';
import { now as clockNow } from '@/lib/time';
import * as svc from './service';

export type { DuePayable, Payable } from './service';

export const tasksApi = {
  /** The current role's tasks, grouped (vouchers, approvals waiting, payments due, holds, open weigh slips). */
  next: (now?: Date) => apiCall(() => svc.myNextTasks(now ?? clockNow())),
  /** The active plant's latest morning summary written by the sweep, or null. */
  morningSummary: () => apiCall(() => svc.latestMorningSummary()),
};
