import type {
  ApprovalItem, Dispatch, Grade, Grn, GatePass, Invoice, Item, Lot, Machine, MaterialIssue, Party, Plant,
  PlantCode, PlantSettings, PriceListEntry, ProductionOrder, PurchaseBill, PurchaseOrder, PurchaseRequest, Quote,
  SalesOrder, ScrapReceipt, ScrapSale, ShiftLog, StageConfig, StockMovement, Zone, ZoneTransfer,
} from '@/types';
import type { AutomationLogEntry, OutboxMessage } from '@/types';
import type { Account, CostCentre, Posting, Voucher } from '@/modules/accounts/types';
import type { WeighSlip } from '@/modules/weighbridge/types';
import type { RecurringVoucher } from '@/modules/accounts/recurring.types';
import type { PaymentRun } from '@/modules/accounts/paymentRun.types';

/** Every entity collection in the mock database, keyed by id. */
export interface Collections {
  items: Item;
  grades: Grade;
  zones: Zone;
  machines: Machine;
  stages: StageConfig;
  parties: Party;
  priceList: PriceListEntry;
  stockMovements: StockMovement;
  lots: Lot;
  gatePasses: GatePass;
  scrapReceipts: ScrapReceipt;
  purchaseRequests: PurchaseRequest;
  purchaseOrders: PurchaseOrder;
  grns: Grn;
  bills: PurchaseBill;
  shiftLogs: ShiftLog;
  productionOrders: ProductionOrder;
  quotes: Quote;
  salesOrders: SalesOrder;
  dispatches: Dispatch;
  invoices: Invoice;
  scrapSales: ScrapSale;
  zoneTransfers: ZoneTransfer;
  materialIssues: MaterialIssue;
  approvals: ApprovalItem;
  automationLog: AutomationLogEntry;
  outbox: OutboxMessage;
  accounts: Account;
  costCentres: CostCentre;
  vouchers: Voucher;
  postings: Posting;
  weighSlips: WeighSlip;
  recurringVouchers: RecurringVoucher;
  paymentRuns: PaymentRun;
}

export type CollectionName = keyof Collections;

export const COLLECTION_NAMES: CollectionName[] = [
  'items', 'grades', 'zones', 'machines', 'stages', 'parties', 'priceList', 'stockMovements', 'lots', 'gatePasses',
  'scrapReceipts', 'purchaseRequests', 'purchaseOrders', 'grns', 'bills', 'shiftLogs', 'productionOrders', 'quotes',
  'salesOrders', 'dispatches', 'invoices', 'scrapSales', 'zoneTransfers', 'materialIssues', 'approvals',
  'automationLog', 'outbox',
  'accounts', 'costCentres', 'vouchers', 'postings',
  'weighSlips',
  'recurringVouchers',
  'paymentRuns',
];

export type Db = { [K in CollectionName]: Record<string, Collections[K]> } & {
  plants: Partial<Record<PlantCode, Plant>>;
  settings: Partial<Record<PlantCode, PlantSettings>>;
  /** Sequence counters: doc numbers and ids. */
  counters: Record<string, number>;
  /** Free-form per-feature values (e.g. `hello:PLX`, guided-demo progress). */
  kv: Record<string, unknown>;
  meta: { fixture: string; seededAt: string };
};

export function emptyDb(): Db {
  const db = { plants: {}, settings: {}, counters: {}, kv: {}, meta: { fixture: 'none', seededAt: '' } } as Db;
  for (const c of COLLECTION_NAMES) (db as Record<string, unknown>)[c] = {};
  return db;
}
