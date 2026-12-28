// Owned by the packaging lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import type { ProductionOrderStatus, PurchaseOrderStatus, PurchaseRequest, QcStatus } from '@/types';
import * as plant from './plant.service';
import * as pur from './purchasing.service';
import * as pro from './pro.service';
import * as qc from './rmQc.service';

/** S-60 plant overview, S-63 production orders, S-64 FG Godown, S-31 raw-material QC. */
export const packagingApi = {
  stageConfig: () => apiCall(() => plant.stageConfig()),
  overview: () => apiCall(() => plant.plantOverview()),
  productionOrders: (f?: { status?: ProductionOrderStatus | ProductionOrderStatus[] }) => apiCall(() => pro.listProductionOrders(f)),
  productionOrder: (id: string) => apiCall(() => pro.getProductionOrderView(id)),
  /** TC-S63-10: orders a machine's shift may be logged against ([] for other stages). */
  prosForMachine: (machineId: string) => apiCall(() => pro.openProsForMachine(machineId)),
  fgGodown: () => apiCall(() => pro.fgGodownView()),
  pickableStock: (itemId: string, soLineId?: string) => apiCall(() => pro.pickableStock(itemId, soLineId)),
  rmQcQueue: (status?: QcStatus[]) => apiCall(() => qc.rmQcQueue(status)),
  rmQcRecent: (limit?: number) => apiCall(() => qc.rmQcRecent(limit)),
  rmQcPendingCount: () => apiCall(() => qc.rmQcPendingCount()),
  decideRmQc: (grnId: string, decision: 'PASS' | 'FAIL', remarks?: string) => apiCall(() => qc.decideRmQc(grnId, decision, remarks)),
};

/** S-61 PR → PO, S-62 gate IN against PO + GRN. */
export const purchasingApi = {
  items: () => apiCall(() => pur.purchasableItems()),
  suppliers: () => apiCall(() => pur.listSuppliers()),
  createPR: (input: pur.PRInput) => apiCall(() => pur.createPR(input)),
  requests: (f?: { status?: PurchaseRequest['status'] }) => apiCall(() => pur.listPurchaseRequests(f)),
  convert: (prId: string, input: pur.ConvertInput) => apiCall(() => pur.convertPRtoPO(prId, input)),
  orders: (f?: { status?: PurchaseOrderStatus | PurchaseOrderStatus[]; postFacto?: boolean }) => apiCall(() => pur.listPurchaseOrders(f)),
  order: (id: string) => apiCall(() => pur.getPurchaseOrderView(id)),
  openForGate: () => apiCall(() => pur.listOpenPosForGate()),
  truckIn: (input: pur.TruckInPoInput) => apiCall(() => pur.truckInAgainstPo(input)),
  trucksInside: () => apiCall(() => pur.listPoTrucksInside()),
  createGrn: (input: pur.GrnInput) => apiCall(() => pur.createGrn(input)),
  grns: (f?: { poId?: string }) => apiCall(() => pur.listGrns(f)),
};
