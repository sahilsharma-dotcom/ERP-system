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
}

/** The document a posting set belongs to. `type` is a voucher type or another document type (PB, SIV, INV, SINV...). */
export interface SourceRef {
  type: string;
  id: string;
  no?: string;
}

/** One ledger entry. Derived from a source document; never edited. */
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
