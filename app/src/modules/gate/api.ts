// Owned by the gate lane. Thin async wrappers (apiCall) over this module's service functions.
// Merged as `api.gate` together with procurement's `gateInwardApi` (truckIn / insideScrap) — keep names distinct.
import { apiCall } from '@/api/client';
import * as s from './service';

export const gateApi = {
  // S-80 dashboard
  expected: (date?: string) => apiCall(() => s.expected(date)),
  board: (q?: string) => apiCall(() => s.board(q)),
  summary: () => apiCall(() => s.summary()),
  // S-81 mark OUT
  pass: (id: string, opts?: { sealNo?: string }) => apiCall(() => s.passView(id, opts)),
  markOut: (id: string, opts?: { sealNo?: string; vehicleNo?: string }) => apiCall(() => s.markOut(id, opts)),
  // S-82 returnable
  createReturnable: (input: s.ReturnableInput) => apiCall(() => s.createReturnable(input)),
  markReturned: (id: string, returns: { index: number; qty: number }[]) => apiCall(() => s.markReturned(id, returns)),
  returnables: () => apiCall(() => s.listReturnables()),
  returnableParties: () => apiCall(() => s.returnableParties()),
  // S-83 register
  register: (f?: s.RegisterFilter) => apiCall(() => s.register(f)),
};
