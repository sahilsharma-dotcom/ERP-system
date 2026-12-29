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
  /** Receipt voucher details: party, mode and the invoices it is adjusted against (ticket 07). */
  receipt?: ReceiptInfo;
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
}
