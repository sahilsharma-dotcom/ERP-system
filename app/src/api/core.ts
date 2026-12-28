import { apiCall } from './client';
import { getDb } from '@/store/db';
import { activePlant } from '@/store/session';
import * as masters from '@/modules/masters/masters.service';
import * as parties from '@/modules/masters/parties.service';
import * as approvals from '@/modules/approvals/service';
import type { ApproveContext } from '@/modules/approvals/approval.registry';
import type { PlantSettings } from '@/types';

export const systemApi = {
  /** S-00 AC5: proves screen → api → store → seed. */
  hello: () => apiCall(() => String(getDb().kv[`hello:${activePlant()}`] ?? '')),
};

export const mastersApi = {
  plant: () => apiCall(() => masters.getPlant()),
  settings: () => apiCall(() => masters.getSettings()),
  updateSettings: (patch: Partial<PlantSettings>) => apiCall(() => masters.updateSettings(patch)),
  items: (f?: Parameters<typeof masters.listItems>[0]) => apiCall(() => masters.listItems(f)),
  item: (id: string) => apiCall(() => masters.getItem(id)),
  grades: (itemId?: string) => apiCall(() => masters.listGrades(itemId)),
  zones: () => apiCall(() => masters.listZones()),
  stages: () => apiCall(() => masters.listStages()),
};

export const partiesApi = {
  list: (f?: parties.PartyFilter) => apiCall(() => parties.listParties(f)),
  get: (id: string) => apiCall(() => parties.getParty(id)),
  create: (input: parties.PartyInput) => apiCall(() => parties.createParty(input)),
  update: (id: string, patch: Partial<parties.PartyInput>) => apiCall(() => parties.updateParty(id, patch)),
};

export const approvalsApi = {
  create: (input: approvals.CreateApprovalInput) => apiCall(() => approvals.createApproval(input)),
  list: (f?: approvals.ApprovalFilter) => apiCall(() => approvals.listApprovals(f)),
  get: (id: string) => apiCall(() => approvals.getApproval(id)),
  pendingCount: () => apiCall(() => approvals.pendingCount()),
  approve: (id: string, ctx?: ApproveContext) => apiCall(() => approvals.approve(id, ctx)),
  reject: (id: string, reason: string) => apiCall(() => approvals.reject(id, reason)),
  history: () => apiCall(() => approvals.listApprovals({ status: ['APPROVED', 'REJECTED'] }).reverse()),
};
