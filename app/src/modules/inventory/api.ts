// Owned by the inventory lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import * as s from './service';

export type { ZoneSummary, ZoneStockRow, ItemLedger, LedgerViewRow, LowStockRow, ZoneTransferInput, MaterialIssueInput } from './service';

export const inventoryApi = {
  /** S-40 zone cards. */
  zones: () => apiCall(() => s.zoneSummaries()),
  /** S-40 zone drill-down, grouped by item × grade or by lot. */
  zoneStock: (f: { zoneId: string; groupBy?: 'item' | 'lot' }) => apiCall(() => s.zoneStock(f)),
  /** S-41 item ledger with running balance. */
  ledger: (f: s.LedgerFilter) => apiCall(() => s.itemLedger(f)),
  ledgerItems: () => apiCall(() => s.ledgerItems()),
  /** S-42 */
  available: (q: s.AvailableQuery) => apiCall(() => s.availableQty(q)),
  lotsInZone: (q: { itemId: string; gradeId?: string; zoneId: string }) => apiCall(() => s.lotsInZone(q)),
  transfer: (input: s.ZoneTransferInput) => apiCall(() => s.createZoneTransfer(input)),
  transfers: () => apiCall(() => s.listTransfers()),
  /** S-43: alerts sorted worst first. Used by the dashboard side panel (S-54) with `{ limit: 3 }`. */
  lowStock: (opts: { limit?: number; includeAll?: boolean } = {}) => apiCall(() => s.lowStock(opts)),
  avgDailyConsumption: (itemId: string, gradeId?: string) => apiCall(() => s.avgDailyConsumption(itemId, gradeId)),
  /** S-44 */
  issueItems: () => apiCall(() => s.issueItems()),
  machines: () => apiCall(() => s.listMachines()),
  issue: (input: s.MaterialIssueInput) => apiCall(() => s.createMaterialIssue(input)),
  issues: () => apiCall(() => s.listIssues()),
};
