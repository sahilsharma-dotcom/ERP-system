// Owned by the weighbridge module. Thin async wrappers (apiCall) over service.ts. Exposed as `api.weighbridge`.
import { apiCall } from '@/api/client';
import * as s from './service';
import type { WeighDocType } from './types';
import * as sum from './summary';

export const weighbridgeApi = {
  /** Start a weigh slip (first weight). */
  start: (input: s.StartInput) => apiCall(() => s.start(input)),
  /** Second weight: completes the slip; gross = max, tare = min. */
  recordSecond: (id: string, kg: number) => apiCall(() => s.recordSecond(id, kg)),
  /** Fee on an Empty/Other slip. */
  setFee: (id: string, fee: number | undefined) => apiCall(() => s.setFee(id, fee)),
  /** The day's slips at the active plant (open slips carry into today). */
  register: (f?: s.RegisterFilter) => apiCall(() => s.register(f)),
  slip: (id: string) => apiCall(() => s.slip(id)),
  openSlips: () => apiCall(() => s.openSlips()),
  /** Link a slip to a gate pass and/or one document (ticket 12). `null` clears a link. */
  link: (id: string, input: s.LinkInput) => apiCall(() => s.link(id, input)),
  /** The slip linked to a document, or null. */
  slipFor: (type: WeighDocType, docId: string) => apiCall(() => s.slipFor(type, docId)),
  /** Slips with no document linked yet. */
  unlinkedSlips: () => apiCall(() => s.unlinkedSlips()),
  /** Documents (with no slip yet) and gate passes a slip can be linked to. */
  linkTargets: (slipId?: string) => apiCall(() => s.linkTargets(slipId)),
  /** Trucks and net kg by purpose, per day, for a date range (ticket 15). */
  summary: (r: sum.SummaryRange) => apiCall(() => sum.summary(r)),
  /** Completed slips behind a summary cell (ticket 15). */
  summarySlips: (f: sum.SummarySlipsFilter) => apiCall(() => sum.summarySlips(f)),
};
