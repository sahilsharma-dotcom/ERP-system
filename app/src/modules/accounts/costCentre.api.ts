// Cost centres and cost allocation (ticket 04). Spread into `api.accounts`.
import { apiCall } from '@/api/client';
import * as c from './costCentre.service';

export const costCentreApi = {
  /** Cost centres of the active plant, in the order added. Active only unless `includeInactive`. */
  costCentres: (f?: { includeInactive?: boolean }) => apiCall(() => c.listCostCentres(f)),
  createCostCentre: (input: { name: string }) => apiCall(() => c.createCostCentre(input)),
  deactivateCostCentre: (id: string) => apiCall(() => c.deactivateCostCentre(id)),
  reactivateCostCentre: (id: string) => apiCall(() => c.reactivateCostCentre(id)),
  /** Posted Direct expenses per cost centre for a date range, with Unallocated and the vouchers behind each total. */
  costCentreSummary: (q: { from?: string; to?: string }) => apiCall(() => c.costCentreSummary(q)),
};
