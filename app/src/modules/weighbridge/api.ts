// Owned by the weighbridge module. Thin async wrappers (apiCall) over service.ts. Exposed as `api.weighbridge`.
import { apiCall } from '@/api/client';
import * as s from './service';

export const weighbridgeApi = {
  /** Start a weighment (first weight). */
  start: (input: s.StartInput) => apiCall(() => s.start(input)),
  /** Second weight: completes the slip; gross = max, tare = min. */
  recordSecond: (id: string, kg: number) => apiCall(() => s.recordSecond(id, kg)),
  /** Fee on an Empty/Other slip. */
  setFee: (id: string, fee: number | undefined) => apiCall(() => s.setFee(id, fee)),
  /** The day's slips at the active plant (open slips carry into today). */
  register: (f?: s.RegisterFilter) => apiCall(() => s.register(f)),
  slip: (id: string) => apiCall(() => s.slip(id)),
  openSlips: () => apiCall(() => s.openSlips()),
};
