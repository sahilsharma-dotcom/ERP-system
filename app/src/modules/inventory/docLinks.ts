import type { RefType } from '@/types';

/**
 * Where a ledger document number links to (S-41 AC1). Routes owned by other lanes are
 * the agreed conventions; if a lane registers a different path, update this map.
 */
const ROUTES: Partial<Record<RefType, (id: string) => string>> = {
  GRN: (id) => `/procurement/grns/${id}`,
  SHIFT_LOG: (id) => `/production/shift-logs/${id}`,
  QC: (id) => `/quality/lots/${id}`,
  ZT: (id) => `/inventory/transfers/${id}`,
  MI: (id) => `/inventory/issues/${id}`,
  DISPATCH: (id) => `/sales/dispatches/${id}`,
  SCRAP_SALE: (id) => `/sales/scrap-sales/${id}`,
};

export const docHref = (refType: RefType, refId: string): string | undefined => ROUTES[refType]?.(refId);

export const REF_LABELS: Record<RefType, string> = {
  GRN: 'GRN', SHIFT_LOG: 'Shift log', QC: 'QC', ZT: 'Zone transfer', MI: 'Material issue', DISPATCH: 'Dispatch',
  SCRAP_SALE: 'Scrap sale', OPENING: 'Opening', ADJUSTMENT: 'Adjustment',
};
