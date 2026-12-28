// Owned by the production lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import type { MachineStatus } from '@/types';
import * as s from './service';

export const productionApi = {
  /** Input / output / waste options for a machine, with available input stock (S-21). */
  formOptions: (machineId: string) => apiCall(() => s.formOptions(machineId)),
  submit: (input: s.ShiftLogInput) => apiCall(() => s.submitShiftLog(input)),
  update: (id: string, input: s.ShiftLogInput) => apiCall(() => s.updateShiftLog(id, input)),
  list: (f?: s.ShiftLogFilter) => apiCall(() => s.listShiftLogs(f)),
  get: (id: string) => apiCall(() => s.getShiftLog(id)),
  detail: (id: string) => apiCall(() => s.shiftLogDetail(id)),
  /** S-22 AC3: stored downtime rows. */
  downtime: (f?: Parameters<typeof s.listDowntime>[0]) => apiCall(() => s.listDowntime(f)),
  lots: (f?: Parameters<typeof s.listLots>[0]) => apiCall(() => s.listLots(f)),
  lot: (id: string) => apiCall(() => s.getLot(id)),
  lotDetail: (id: string) => apiCall(() => s.lotDetail(id)),
  lotRemaining: (id: string) => apiCall(() => s.lotRemaining(id)),
  board: () => apiCall(() => s.lineBoard()),
};

export const machinesApi = {
  list: (f?: { stage?: string }) => apiCall(() => s.listMachines(f)),
  get: (id: string) => apiCall(() => s.getMachine(id)),
  update: (id: string, patch: { targetYield?: number; status?: MachineStatus }) => apiCall(() => s.updateMachine(id, patch)),
};
