/**
 * Shared domain contracts (S-01). FROZEN after Phase 0.
 * Extend only by adding OPTIONAL fields; never rename or remove. Feature-private
 * shapes belong in the feature's own `types.ts`.
 *
 * Conventions
 * - Every transactional entity carries `plant` and is scoped by the api layer.
 * - Timestamps are ISO strings (`at`, `inAt`, `createdAt`...). Business dates are
 *   IST calendar dates as `YYYY-MM-DD` strings (`date`, `shiftDate`, `dueDate`).
 * - Quantities are numbers in the item's base `uom` (kg unless stated).
 * - Money is a number in rupees (2 decimals), formatted only at the edge.
 */

// ───────────────────────────── Core ─────────────────────────────
export type PlantCode = 'PLX' | 'PLM';
export const PLANT_CODES: PlantCode[] = ['PLX', 'PLM'];

export type RoleCode = 'PH' | 'GS' | 'WB' | 'PO' | 'SS' | 'QC' | 'SK' | 'SD' | 'AC';
export const ROLE_CODES: RoleCode[] = ['PH', 'GS', 'WB', 'PO', 'SS', 'QC', 'SK', 'SD', 'AC'];

export interface Role {
  code: RoleCode;
  name: string;
  device: 'desktop' | 'mobile' | 'tablet';
  /** Display name of the demo person in that role. */
  person: string;
}

export interface Plant {
  code: PlantCode;
  name: string;
  legalName: string;
  division: 'Recycling' | 'Packaging';
  city: string;
  stateCode: string; // '05' Uttarakhand
  gstin: string;
  docPrefix: PlantCode;
}

export interface Session {
  plant: PlantCode;
  role: RoleCode;
}

export type ShiftCode = 'A' | 'B' | 'C';

/** Plant-level configurable values (Open Questions defaults, User Stories §16). */
export interface PlantSettings {
  plant: PlantCode;
  /** S-14: rate more than X% above today's average needs a remark. */
  rateThresholdPct: number;
  /** S-72: SO line more than X% below list needs approval. */
  discountThresholdPct: number;
  /** S-17: bill due date = bill date + N days. */
  paymentDays: number;
  /** S-12: sorted vs net tolerance (±%). */
  sortingTolerancePct: number;
  /** S-21: unaccounted loss above X% needs a remark. */
  unaccountedRemarkPct: number;
  /** S-60: default bags per bale. */
  defaultBagsPerBale: number;
  /** Ticket 16: automation rule switches and rule settings (optional; defaults come from each rule). */
  automations?: AutomationSettings;
  /** Ticket 14: weigh-slip net vs invoiced weight tolerance (±%) before a Dispatch's Gate pass goes on weight hold. Default 0.5. */
  dispatchWeightTolerancePct?: number;
  /** Ticket 03: a Direct expense whose net amount is above this (₹) needs Plant Head approval. Missing = 25,000. */
  expenseApprovalThreshold?: number;
  /** Ticket 17: a payment run whose total is above this (₹) needs Plant Head approval before its vouchers post. Missing = 5,00,000. */
  paymentRunThreshold?: number;
}

// ───────────────────────────── Masters ─────────────────────────────
export type ItemCategory = 'RM' | 'WIP' | 'FG' | 'SCRAP' | 'CONSUMABLE';
export type Uom = 'kg' | 'nos' | 'm' | 'rolls' | 'bags' | 'litre';

export interface AltUom {
  uom: string; // 'bales', 'bags', 'rolls'
  /** How many base-uom units make ONE alt unit (1 bale = 250 kg → factor 250). */
  factor: number;
}

export interface StockPolicy {
  gradeId?: string;
  minStock: number;
  /** Seeded fallback when no shift logs exist (S-43). */
  avgDailyConsumption: number;
}

/** Bag specification for made-to-order bag items (S-63, S-71). */
export interface BagSpec {
  widthMm: number;
  lengthMm: number;
  gsm: number;
  colour: string;
  laminated: boolean;
  printColours: number;
  artworkRef: string;
}

export interface Item {
  id: string;
  plant: PlantCode;
  code: string;
  name: string;
  category: ItemCategory;
  uom: Uom;
  hsn: string;
  /** GST % — placeholder until the client's CA confirms. */
  gstRate: number;
  altUom?: AltUom;
  /** Default zone code where this item is stored (e.g. 'BALE_YARD'). */
  defaultZone: ZoneCode;
  /** True if sold to customers (FG and some WIP like flakes / plain fabric). */
  sellable?: boolean;
  /** S-63: printed bags are made to order. */
  mto?: boolean;
  /** Weight of one unit in kg, for items whose uom is not kg (bags). */
  kgPerUnit?: number;
  /** Bags per bale for bag items (S-60). */
  bagsPerBale?: number;
  /** Fabric attributes (S-60). */
  fabric?: { widthM: number; gsm: number; colour: string };
  /** For QC FAIL→SCRAP: which scrap item this becomes (S-30). */
  scrapItemId?: string;
  stockPolicy?: StockPolicy[];
}

export interface Grade {
  id: string; // globally unique, e.g. 'CLEAR', 'FLK_NATURAL', 'SOLID_BLACK'
  itemId: string;
  name: string;
  sort: number;
}

export type ZoneCode = 'BALE_YARD' | 'RM_STORE' | 'WIP' | 'FG_GODOWN' | 'SCRAP_YARD' | 'STORES';

export interface Zone {
  id: string; // `${plant}-${code}` e.g. 'PLX-BALE_YARD'
  plant: PlantCode;
  code: ZoneCode;
  name: string;
  sort: number;
}

export type MachineStatus = 'RUNNING' | 'IDLE' | 'BREAKDOWN';

export interface Machine {
  id: string; // `${plant}-${code}` e.g. 'PLX-HW-02'
  plant: PlantCode;
  code: string; // 'HW-02'
  name: string; // 'Wash Line 2'
  stage: string; // StageConfig.id
  capacityKgHr: number;
  targetYield: number; // 0–100, 1 decimal
  status: MachineStatus;
}

export interface StageIo {
  itemId: string;
  zone: ZoneCode;
}

/** Process stage config, drives the shift-log form and dashboard (S-20, S-21, S-50, S-60). */
export interface StageConfig {
  id: string; // 'HOT_WASH', 'TAPE_EXTRUSION'
  plant: PlantCode;
  name: string;
  order: number;
  inputs: StageIo[];
  outputs: StageIo[];
  /** Waste items a supervisor can pick for each waste type. */
  waste: { sellable: string[]; reusable: string[] };
  optional?: boolean;
  /** Dashboard KPI anchors (TC-E5-01): first stage input, final stage output. */
  isFirst?: boolean;
  isFinal?: boolean;
}

export type PartyType = 'supplier' | 'customer';
export type PartyKind = 'SCRAP_DEALER' | 'RM_SUPPLIER' | 'CUSTOMER' | 'SCRAP_BUYER' | 'SERVICE';

export interface Address {
  line1: string;
  city: string;
  stateCode: string;
  pincode?: string;
}

export interface Party {
  id: string;
  plant: PlantCode;
  type: PartyType;
  kind: PartyKind;
  name: string; // 'Gupta Traders'
  town: string; // 'Rudrapur'
  mobile?: string;
  gstRegistered: boolean;
  gstin?: string;
  /** 2-digit state code. Derived from the GSTIN when registered. */
  stateCode: string;
  billingAddress?: Address;
  shippingAddress?: Address;
  contactPerson?: string;
  paymentTermsDays?: number;
  createdAt: string;
}

export interface PriceListEntry {
  id: string;
  plant: PlantCode;
  itemId: string;
  gradeId?: string;
  uom: string;
  rate: number;
  effectiveFrom: string; // YYYY-MM-DD
}

// ───────────────────────────── Stock ─────────────────────────────
export type RefType =
  | 'GRN'
  | 'SHIFT_LOG'
  | 'QC'
  | 'ZT'
  | 'MI'
  | 'DISPATCH'
  | 'SCRAP_SALE'
  | 'OPENING'
  | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  plant: PlantCode;
  itemId: string;
  gradeId?: string;
  zoneId: string;
  lotId?: string;
  /** Positive = in, negative = out. */
  qty: number;
  uom: string;
  refType: RefType;
  refId: string;
  /** Human document number for ledger display (optional). */
  refNo?: string;
  /** S-64: stock reserved for a sales order line. */
  reservedFor?: string;
  at: string;
}

export type QcStatus = 'PENDING' | 'PASSED' | 'FAILED' | 'HOLD';
export type QcDecision = 'PASS' | 'FAIL' | 'HOLD';

export interface QcEntry {
  decision: QcDecision;
  failAction?: 'REWORK' | 'SCRAP';
  remarks: string;
  inspector: string;
  at: string;
}

export interface Lot {
  id: string;
  plant: PlantCode;
  lotNo: string; // PLX/LOT/26-27/0001
  itemId: string;
  gradeId?: string;
  qty: number; // produced / received qty
  zoneId: string; // current zone
  source: 'SHIFT_LOG' | 'GRN';
  sourceId: string;
  machineId?: string;
  shiftDate?: string;
  shift?: ShiftCode;
  producedAt: string;
  qcStatus: QcStatus;
  /** Blocked lots cannot move out (HOLD, or RM GRN awaiting QC). Enforced in lib/stock. */
  blocked: boolean;
  rework?: boolean;
  reservedFor?: string; // SO line id (S-64)
  qcHistory: QcEntry[];
}

// ───────────────────────────── Gate ─────────────────────────────
export type GatePassType = 'INWARD' | 'OUTWARD' | 'RETURNABLE' | 'SCRAP';
export type GatePassStatus =
  | 'INSIDE' // inward vehicle in the plant
  | 'PENDING_APPROVAL'
  | 'APPROVED' // approved, waiting to go out
  | 'REJECTED'
  | 'OUT' // returnable items are out
  | 'PARTLY_RETURNED'
  | 'CLOSED'
  | 'CANCELLED';

export interface ReturnableItem {
  desc: string;
  qty: number;
  mark?: string;
  returnedQty: number;
}

export interface GatePass {
  id: string;
  plant: PlantCode;
  passNo: string; // PLX/GPI/... GPO GPR GPS
  type: GatePassType;
  status: GatePassStatus;
  vehicleNo?: string;
  driverName?: string;
  driverMobile?: string;
  partyId?: string;
  /** Linked document: scrap receipt / PO / dispatch / scrap sale. */
  refType?: 'SCRAP_RECEIPT' | 'PO' | 'DISPATCH' | 'SCRAP_SALE' | 'RETURNABLE';
  refId?: string;
  materialType?: string;
  approxQty?: number;
  photoRef?: string;
  approvalId?: string;
  invoiceId?: string;
  ewayBillNo?: string;
  sealNo?: string;
  items?: ReturnableItem[];
  purpose?: string;
  expectedReturn?: string; // YYYY-MM-DD
  inAt?: string;
  outAt?: string;
  createdAt: string;
  approvedBy?: string;
}

// ───────────────────────────── Procurement ─────────────────────────────
export type ScrapReceiptStatus =
  | 'AT_GATE'
  | 'WEIGHED_GROSS'
  | 'UNLOADED'
  | 'WEIGHED_TARE'
  | 'SORTED'
  | 'DEDUCTED'
  | 'RATE_PENDING_APPROVAL'
  | 'REJECTED'
  | 'APPROVED'
  | 'BILLED'
  | 'PAID';

export interface Deduction {
  moisturePct: number;
  labelsPct: number;
  dirtPct: number;
  fixedKg: number;
}

export interface ScrapGradeLine {
  gradeId: string; // CLEAR | GREEN | BROWN | MIXED | REJECTS
  sortedKg: number;
  deduction?: Deduction;
  acceptedKg?: number;
  rate?: number; // ₹/kg proposed
  finalRate?: number; // after PH modify/approve
  remark?: string;
}

export interface ScrapReceipt {
  id: string;
  plant: PlantCode;
  receiptNo: string; // PLX/SR/26-27/0001
  status: ScrapReceiptStatus;
  statusAt: string; // when it entered the current status (S-18 stuck rule)
  dealerId: string;
  vehicleNo: string;
  driverName: string;
  driverMobile: string;
  materialType: string;
  approxQty?: number;
  photoRef?: string;
  gatePassId: string;
  inAt: string;
  // Gross, tare and net live only on the linked weigh slip (ticket 13): read them via weighbridge/scrapFlow receiptWeights().
  unloadedAt?: string;
  lines: ScrapGradeLine[];
  approvalId?: string;
  poId?: string;
  grnId?: string;
  billId?: string;
  totalValue?: number;
  history: { status: ScrapReceiptStatus; at: string; by: RoleCode }[];
}

export interface PurchaseOrderLine {
  itemId: string;
  gradeId?: string;
  qty: number;
  uom: string;
  rate: number;
  gstRate: number;
  receivedQty: number;
}

export type PurchaseOrderStatus = 'OPEN' | 'PARTLY_RECEIVED' | 'CLOSED';

export interface PurchaseOrder {
  id: string;
  plant: PlantCode;
  poNo: string;
  postFacto: boolean;
  supplierId: string;
  date: string;
  deliveryDate?: string;
  terms?: string;
  status: PurchaseOrderStatus;
  lines: PurchaseOrderLine[];
  scrapReceiptId?: string;
  prId?: string;
  createdAt: string;
}

export interface PurchaseRequest {
  id: string;
  plant: PlantCode;
  prNo: string;
  itemId: string;
  qty: number;
  requiredBy: string;
  requestedBy: string;
  status: 'OPEN' | 'CONVERTED';
  poId?: string;
  createdAt: string;
}

export interface GrnLine {
  itemId: string;
  gradeId?: string;
  qty: number;
  rate: number;
  lotId?: string;
  status?: 'OK' | 'REJECTED_RETURN';
}

export interface Grn {
  id: string;
  plant: PlantCode;
  grnNo: string;
  poId: string;
  supplierId: string;
  zoneId: string;
  date: string;
  lines: GrnLine[];
  qcStatus?: QcStatus; // non-scrap RM GRN (S-31)
  scrapReceiptId?: string;
  gatePassId?: string;
  createdAt: string;
}

export type PaymentStatus = 'PENDING' | 'PART_PAID' | 'PAID';
export type PaymentMode = 'CASH' | 'UPI' | 'NEFT' | 'CHEQUE';

export interface Payment {
  amount: number;
  mode: PaymentMode;
  reference?: string;
  date: string;
  at: string;
  /** Set when the payment was reversed (its Payment voucher cancelled). It stays in the list but no longer counts as paid. */
  reversed?: { at: string; reason?: string };
}

export interface PurchaseBill {
  id: string;
  plant: PlantCode;
  billNo: string; // our number: SIV for self-invoice, PB for registered
  kind: 'SUPPLIER_INVOICE' | 'SELF_INVOICE';
  supplierId: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  grnId: string;
  scrapReceiptId?: string;
  date: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  grnAmount: number;
  differsBy?: number;
  rcm: boolean;
  note?: string;
  dueDate: string;
  paymentStatus: PaymentStatus;
  payments: Payment[];
  createdAt: string;
}

// ───────────────────────────── Production ─────────────────────────────
export type WasteType = 'SELLABLE' | 'REUSABLE' | 'DISPOSAL';

export interface WasteLine {
  type: WasteType;
  itemId?: string; // required for SELLABLE / REUSABLE
  kg: number;
}

export const DOWNTIME_REASONS = [
  'Screen choke',
  'Power cut',
  'Raw material shortage',
  'Mechanical breakdown',
  'Changeover',
  'Planned maintenance',
  'Other',
] as const;
export type DowntimeReason = (typeof DOWNTIME_REASONS)[number];

export interface DowntimeRow {
  minutes: number;
  reason: DowntimeReason;
  remark?: string;
}

export interface ShiftLog {
  id: string;
  plant: PlantCode;
  date: string; // shift date YYYY-MM-DD
  shift: ShiftCode;
  machineId: string;
  stage: string;
  input: { itemId: string; gradeId?: string; zoneId: string; kg: number; lotId?: string };
  output: { itemId: string; gradeId?: string; kg: number; pieces?: number };
  waste: WasteLine[];
  downtime: DowntimeRow[];
  yieldPct: number;
  unaccountedKg: number;
  remark?: string;
  supervisor: string;
  lotId?: string;
  productionOrderId?: string;
  /** True for historical seed logs that never posted stock. */
  seeded?: boolean;
  createdAt: string;
}

export type ProductionOrderStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
export type PROStage = 'FABRIC' | 'LAMINATION' | 'PRINTING' | 'STITCHING' | 'BALED';

export interface ProductionOrder {
  id: string;
  plant: PlantCode;
  proNo: string;
  soId: string;
  soLineId: string;
  itemId: string;
  qtyBags: number;
  bagSpec: BagSpec;
  status: ProductionOrderStatus;
  progress: Partial<Record<PROStage, number>>;
  overProduced?: Partial<Record<PROStage, number>>;
  createdAt: string;
}

// ───────────────────────────── Sales ─────────────────────────────
export interface SalesLine {
  id: string;
  itemId: string;
  gradeId?: string;
  qty: number;
  uom: string;
  rate: number;
  listRate?: number;
  discountPct?: number;
  bagSpec?: BagSpec;
}

export type QuoteStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'EXPIRED';

export interface Quote {
  id: string;
  plant: PlantCode;
  quoteNo: string;
  customerId: string;
  date: string;
  validUntil: string;
  status: QuoteStatus;
  lines: SalesLine[];
  terms?: string;
  soId?: string;
  createdAt: string;
}

export type SalesOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'IN_PRODUCTION'
  | 'READY'
  | 'PARTLY_DISPATCHED'
  | 'DISPATCHED'
  | 'INVOICED';

export interface SalesOrderLine extends SalesLine {
  producedQty?: number;
  dispatchedQty: number;
  invoicedQty: number;
  status?: 'OPEN' | 'READY';
  productionOrderId?: string;
}

export interface SalesOrder {
  id: string;
  plant: PlantCode;
  soNo: string;
  customerId: string;
  quoteId?: string;
  date: string;
  dueDate: string;
  status: SalesOrderStatus;
  lines: SalesOrderLine[];
  approvalId?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface DispatchPick {
  soLineId: string;
  lotId: string;
  itemId: string;
  gradeId?: string;
  qty: number;
}

export interface Dispatch {
  id: string;
  plant: PlantCode;
  dnNo: string;
  soId: string;
  customerId: string;
  date: string;
  picks: DispatchPick[];
  vehicleNo: string;
  driverName: string;
  transporter?: string;
  lrNo?: string;
  tare?: number;
  gross?: number;
  net?: number;
  weightWarning?: boolean;
  gatePassId: string;
  invoiceId?: string;
  createdAt: string;
}

export interface InvoiceLine {
  itemId: string;
  gradeId?: string;
  hsn: string;
  qty: number;
  uom: string;
  rate: number;
  taxable: number;
  gstRate: number;
}

export interface Invoice {
  id: string;
  plant: PlantCode;
  invoiceNo: string; // PLX/INV/... or PLX/SINV/...
  kind: 'TAX' | 'SCRAP';
  customerId: string;
  date: string;
  placeOfSupply: string; // state code
  lines: InvoiceLine[];
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  amountInWords: string;
  ewayBillNo?: string;
  irn?: string;
  dispatchId?: string;
  soId?: string;
  gatePassId?: string;
  scrapSaleId?: string;
  status: 'ACTIVE' | 'CANCELLED';
  createdAt: string;
  /** Set when the invoice is cancelled (ticket 07). */
  cancelledAt?: string;
  cancelReason?: string;
}

export interface ScrapSale {
  id: string;
  plant: PlantCode;
  buyerId: string;
  lines: { itemId: string; kg: number; rate: number }[];
  invoiceId: string;
  gatePassId: string;
  approvalId: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CLOSED';
  vehicleNo?: string;
  createdAt: string;
}

// ───────────────────────────── Inventory docs ─────────────────────────────
export interface ZoneTransfer {
  id: string;
  plant: PlantCode;
  ztNo: string;
  itemId: string;
  gradeId?: string;
  lotId?: string;
  fromZoneId: string;
  toZoneId: string;
  qty: number;
  remark?: string;
  createdAt: string;
}

export interface MaterialIssue {
  id: string;
  plant: PlantCode;
  miNo: string;
  itemId: string;
  qty: number;
  machineId: string;
  requestedBy: string;
  remark?: string;
  createdAt: string;
}

// ───────────────────────────── Approvals ─────────────────────────────
export type ApprovalType = 'SCRAP_RATE' | 'SALES_DISCOUNT' | 'GATE_PASS' | 'DEMO' | (string & {});
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ApprovalItem {
  id: string;
  plant: PlantCode;
  type: ApprovalType;
  title: string;
  refType: string;
  refId: string;
  refNo?: string;
  raisedBy: RoleCode;
  raisedAt: string;
  /** Headline value for the list: ₹ amount or qty text. */
  keyValue: number | string;
  keyValueKind?: 'INR' | 'KG' | 'TEXT';
  status: ApprovalStatus;
  decidedBy?: RoleCode;
  decidedAt?: string;
  reason?: string;
  originalValues?: unknown;
  finalValues?: unknown;
  payload?: unknown;
}

// ───────────────────────────── Automations (ticket 16) ─────────────────────────────
/** Per-plant rule switches and rule settings. Lives in PlantSettings so Fresh start keeps it. */
export interface AutomationSettings {
  /** ruleId → on/off. Missing = the rule's default (on). */
  enabled?: Record<string, boolean>;
  /** `${ruleId}.${settingKey}` → value. Missing = the setting's default. */
  params?: Record<string, number>;
}

/** One action an automation took (or failed to take). Firing keys are unique per plant. */
export interface AutomationLogEntry {
  id: string;
  plant: PlantCode;
  ruleId: string;
  ruleTitle: string;
  at: string;
  /** Firing key: rule + subject + period, e.g. `reminder:ap_1:4h`. */
  key: string;
  status: 'DONE' | 'FAILED';
  message: string;
  error?: string;
  subjectType?: string;
  subjectId?: string;
  subjectNo?: string;
  /** Bell alert for this role (shown until read). */
  notify?: RoleCode;
  link?: string;
  readAt?: string;
}

/** A mocked outbound message ("Demo: WhatsApp not sent"). */
export interface OutboxMessage {
  id: string;
  plant: PlantCode;
  ruleId: string;
  logId: string;
  at: string;
  channel: 'WHATSAPP';
  to: RoleCode;
  toName: string;
  title: string;
  body: string;
  link?: string;
}
