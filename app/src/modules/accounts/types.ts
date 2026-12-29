import type { PaymentMode, PlantCode, RoleCode } from '@/types';

/** The eight groups the chart of accounts is arranged under. */
export type AccountHead =
  | 'EXPENSES' | 'INCOME' | 'ASSETS' | 'LIABILITIES' | 'BANK_CASH' | 'DUTIES_TAXES' | 'SUNDRY_DEBTORS' | 'SUNDRY_CREDITORS';

/** A stored ledger account (expense, income, tax, bank, cash...). Party accounts are virtual and never stored. */
export interface Account {
  id: string;
  plant: PlantCode;
  name: string;
  head: AccountHead;
  active: boolean;
  /** Seeded standard account (Cash, CGST Input...). Auto-postings rely on it, so it cannot be deactivated. */
  system?: boolean;
  /** Default HSN/SAC and GST rate for voucher lines (story 4). */
  hsnSac?: string;
  gstRate?: number;
  createdAt: string;
}

/** What callers see for any account, stored or virtual. */
export interface AccountView {
  id: string;
  name: string;
  head: AccountHead;
  active: boolean;
  kind: 'LEDGER' | 'PARTY';
  /** Set for party (virtual) accounts. */
  partyId?: string;
  system?: boolean;
  hsnSac?: string;
  gstRate?: number;
}

/** JV journal. Tickets 02+ use DE, PV, RV, DBN (debit note; DN is the dispatch note), CRN (credit note). */
export type VoucherType = 'JV' | 'DE' | 'PV' | 'RV' | 'DBN' | 'CRN';
export type VoucherStatus = 'OPEN' | 'PENDING_APPROVAL' | 'POSTED' | 'CANCELLED';

export interface VoucherLine {
  accountId: string;
  debit: number;
  credit: number;
  narration?: string;
}

export interface Voucher {
  id: string;
  plant: PlantCode;
  type: VoucherType;
  /** Doc number, given when the voucher is posted (PLX/JV/26-27/0001). */
  no?: string;
  /** Voucher date, YYYY-MM-DD (IST). */
  date: string;
  status: VoucherStatus;
  lines: VoucherLine[];
  narration?: string;
  createdBy: RoleCode;
  createdAt: string;
  postedAt?: string;
  /** The document this voucher was raised from, e.g. the Purchase bill a recorded payment belongs to (ticket 06). */
  origin?: SourceRef & { paymentIndex?: number };
  /** Set on Payment vouchers entered against a party (ticket 08): mode, reference and bill adjustments. */
  payment?: PaymentDetail;
  /** Receipt voucher details: party, mode and the invoices it is adjusted against (ticket 07). */
  receipt?: ReceiptInfo;
  /** Set on DE vouchers (ticket 02). */
  expense?: DirectExpense;
  /** Cost Allocation of the taxable value across cost centres (ticket 04). Absent = Unallocated. */
  costAllocation?: CostAllocation;
}

/** The document a posting set belongs to. `type` is a voucher type or another document type (PB, SIV, INV, SINV...). */
export interface SourceRef {
  type: string;
  id: string;
  no?: string;
}

/** One debit or credit line in an Account (a Posting). Derived from a source document; never edited. */
export interface Posting {
  id: string;
  plant: PlantCode;
  /** Financial year, "26-27". */
  fy: string;
  date: string;
  accountId: string;
  debit: number;
  credit: number;
  narration?: string;
  source: SourceRef;
  /** Monotonic order of writing, for stable statements. */
  seq: number;
  /** Set on a reversing posting (a cancelled voucher or invoice): the posting it reverses. Written with the posting. */
  reverses?: string;
}

/** A plant's cost centre (Washing Line, Admin...). Master data; ticket 04 builds on it. */
export interface CostCentre {
  id: string;
  plant: PlantCode;
  name: string;
  active: boolean;
  createdAt: string;
}

// ───────────────────────────── Payment voucher (ticket 08) ─────────────────────────────

/** What a Payment voucher can be adjusted against: a Purchase bill (PB / SIV) or a Direct Expense voucher (DE). */
export type PayableType = 'PB' | 'SIV' | 'DE';

/** One open bill or expense voucher of a party, with what is still owed on it. */
export interface OpenItem {
  type: PayableType;
  id: string;
  no: string;
  date: string;
  dueDate?: string;
  /** Vendor's own bill no, when known. */
  billRef?: string;
  total: number;
  /** Already paid / adjusted (posted payments only). */
  adjusted: number;
  outstanding: number;
}

/** An amount of a Payment voucher set against one open item. */
export interface PaymentAdjustment {
  type: PayableType;
  id: string;
  no?: string;
  amount: number;
  /** For bills: the index in `bill.payments` this adjustment recorded (set when the voucher posts). */
  paymentIndex?: number;
}

/** The payment part of a Payment voucher entered against a party. */
export interface PaymentDetail {
  partyId: string;
  mode: PaymentMode;
  /** UTR / cheque no / UPI ref. */
  reference?: string;
  /** Cash or Bank account credited. */
  accountId: string;
  amount: number;
  adjustments: PaymentAdjustment[];
  /** amount − adjustments: stays on the party's account as an advance. */
  onAccount: number;
}

/** One invoice a Receipt voucher is adjusted against (ticket 07). */
export interface ReceiptAdjustment {
  invoiceId: string;
  invoiceNo: string;
  amount: number;
}

/** What a Receipt voucher records beyond its lines: who paid, how, and what it settles. */
export interface ReceiptInfo {
  partyId: string;
  mode: PaymentMode;
  /** UTR / cheque no. Required unless cash. */
  reference?: string;
  adjustments: ReceiptAdjustment[];
  /** The part of the receipt not adjusted against any invoice. */
  onAccount: number;
  /** Adjustments released to on account because their invoice was cancelled (history only). */
  released?: (ReceiptAdjustment & { at: string })[];
}

// ───────────────────────────── Direct expense (ticket 02) ─────────────────────────────

/** Voucher-level input type (story 13): can ITC be claimed on this bill? */
export type ExpenseInputType = 'GST_INPUT' | 'NO_INPUT' | 'INELIGIBLE';

/** CGST+SGST inside the plant's state, IGST otherwise (story 16). */
export type ExpenseTaxType = 'CGST_SGST' | 'IGST';

/** One item line of a Direct expense, as the vendor bill shows it (story 14). */
export interface ExpenseLineInput {
  item: string;
  hsnSac?: string;
  unit?: string;
  nos?: number;
  recQty?: number;
  billQty: number;
  rate: number;
  /** Packing %, on the amount after discount. */
  packPct?: number;
  /** Discount %, on the amount. */
  discPct?: number;
  gstRate: number;
  /** RCM Y/N: the plant pays the tax under reverse charge. */
  rcm: boolean;
  /** Input Y/N: the tax is claimable as input credit. N puts the tax into the expense cost. */
  input: boolean;
}

/** A computed line: amounts per the bill and the tax split. */
export interface ExpenseLine extends ExpenseLineInput {
  amount: number;
  discAmt: number;
  packAmt: number;
  taxable: number;
  taxType: ExpenseTaxType;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
}

/** The Item Total tab (story 18). */
export interface ExpenseTotals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  /** Tax the plant owes under reverse charge. */
  rcmLiability: number;
  /** Input credit claimed (input = Y lines, RCM or not). */
  inputCredit: number;
  /** What the voucher credits to the Credit A/c: taxable + non-RCM tax. */
  net: number;
}

/** Snapshot of the Bill From / Ship From party at save time (story 9). */
export interface ExpenseParty {
  partyId: string;
  name: string;
  address?: string;
  gstin?: string;
  pan?: string;
  stateCode: string;
}

/** The Direct expense part of a DE voucher. */
export interface DirectExpense {
  billNo: string;
  billDate: string;
  billFrom: ExpenseParty;
  shipFrom?: ExpenseParty;
  debitAccountId: string;
  creditAccountId: string;
  inputType: ExpenseInputType;
  lines: ExpenseLine[];
  totals: ExpenseTotals;
  /** "Exps of Emp": the employee whose expense this is (ticket 03). */
  expsOfEmp?: string;
  /** "Aprov by Emp": the employee who approved it (ticket 03). */
  aprovByEmp?: string;
}

// ───────────────────────────── Cost allocation (ticket 04) ─────────────────────────────

/** Split by rupee amount or by % of the taxable value. */
export type CostAllocationMode = 'AMOUNT' | 'PCT';

export interface CostAllocationLineInput {
  costCentreId: string;
  /** Rupees (AMOUNT) or percent (PCT). */
  value: number;
}

export interface CostAllocationInput {
  mode: CostAllocationMode;
  lines: CostAllocationLineInput[];
}

/** A stored allocation line: `amount` is the rupee share, to the paisa. Lines always sum to the voucher's taxable value. */
export interface CostAllocationLine extends CostAllocationLineInput {
  amount: number;
}

export interface CostAllocation {
  mode: CostAllocationMode;
  lines: CostAllocationLine[];
}
