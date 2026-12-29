/**
 * THE data-access layer (scope §11). Screens call only `api.*`; today it talks to the
 * Zustand store, later it can be swapped for REST without touching screens.
 * Each namespace below is owned by one lane (its `modules/<m>/api.ts`); add functions there.
 */
import { systemApi, mastersApi, partiesApi, approvalsApi } from './core';
import { sessionApi } from './session';
import { procurementApi, gateInwardApi } from '@/modules/procurement/api';
import { gateApi } from '@/modules/gate/api';
import { productionApi, machinesApi } from '@/modules/production/api';
import { qualityApi } from '@/modules/quality/api';
import { inventoryApi } from '@/modules/inventory/api';
import { dashboardApi } from '@/modules/dashboard/api';
import { salesApi } from '@/modules/sales/api';
import { packagingApi, purchasingApi } from '@/modules/packaging/api';
import { reportsApi } from '@/modules/reports/api';
import { searchApi } from '@/modules/search/api';
import { demoApi } from '@/modules/demo/api';
import { automationsApi } from '@/modules/automations/api';
import { accountsApi } from '@/modules/accounts/api';
import { weighbridgeApi } from '@/modules/weighbridge/api';
import { tasksApi } from '@/modules/tasks/api';

export const api = {
  system: systemApi,
  session: sessionApi,
  masters: mastersApi,
  parties: partiesApi,
  approvals: approvalsApi,
  /** S-10 truckIn (procurement lane) + S-80..83 (gate lane). */
  gate: { ...gateInwardApi, ...gateApi },
  procurement: procurementApi,
  machines: machinesApi,
  production: productionApi,
  quality: qualityApi,
  inventory: inventoryApi,
  dashboard: dashboardApi,
  sales: salesApi,
  packaging: packagingApi,
  purchasing: purchasingApi,
  reports: reportsApi,
  search: searchApi,
  demo: demoApi,
  automations: automationsApi,
  accounts: accountsApi,
  weighbridge: weighbridgeApi,
  tasks: tasksApi,
};

export type Api = typeof api;
export { useApi, useAction, useDataVersion } from './useApi';
export { useSession, useDataMode } from './session';
export { setApiDelay } from './client';
