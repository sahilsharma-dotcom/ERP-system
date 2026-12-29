/**
 * Payment hold on a Purchase bill (Maharishi parity ticket 17, spec stories 66–67).
 * A bill whose billed (taxable) amount differs from its GRN value beyond the rule's tolerance gets a PAYMENT_HOLD
 * approval, raised by the `bill.paymentHold` automation rule on `bill.created` (paymentHold.rule.ts).
 * "Is it on hold?" is asked of the approvals (no copied status on the bill). A bill is payable when it never had a
 * hold or its latest hold was approved; a rejected difference keeps it unpayable.
 * Every payment of a bill goes through `recordPayment`, which calls `assertBillPayable`.
 */
import { AppError } from '@/lib/errors';
import { round2 } from '@/lib/gst';
import { getDb } from '@/store/db';
import { latestHold, type HoldKind } from '@/modules/approvals/holds';
import type { ApprovalStatus, PurchaseBill } from '@/types';

export const PAYMENT_HOLD = 'PAYMENT_HOLD';
export const PAYMENT_HOLD_REF = 'BILL';
export const PAYMENT_HOLD_RULE = 'bill.paymentHold';
export const PAYMENT_HOLD_KIND: HoldKind = { type: PAYMENT_HOLD, refType: PAYMENT_HOLD_REF };
export const DEFAULT_BILL_GRN_TOLERANCE_PCT = 1;

export class PaymentHoldError extends AppError {
  constructor(message = 'This bill is on payment hold', details?: unknown) {
    super('PAYMENT_HOLD', message, details);
  }
}

/** One GRN line as the Plant Head sees it: PO rate, GRN quantity and value. */
export interface PaymentHoldLine {
  itemId: string;
  gradeId?: string;
  name: string;
  poRate?: number;
  grnQty: number;
  grnRate: number;
  grnValue: number;
}

/** Snapshot stored on the hold when it is raised. */
export interface PaymentHoldPayload {
  billId: string;
  billNo: string;
  supplierInvoiceNo?: string;
  dealerName: string;
  grnNo: string;
  poNo?: string;
  lines: PaymentHoldLine[];
  grnAmount: number;
  billedTaxable: number;
  billTotal: number;
  /** billed taxable − GRN value. */
  diff: number;
  diffPct: number;
  tolerancePct: number;
}

/** Bill vs GRN: the difference and whether it is beyond the tolerance. Pure. */
export function billDifference(b: Pick<PurchaseBill, 'taxable' | 'grnAmount'>, tolerancePct: number): { diff: number; diffPct: number; beyond: boolean } {
  const diff = round2(b.taxable - b.grnAmount);
  const diffPct = b.grnAmount > 0 ? round2((diff / b.grnAmount) * 100) : 0;
  const exact = b.grnAmount > 0 ? Math.abs(diff / b.grnAmount) * 100 : 0;
  return { diff, diffPct, beyond: exact > tolerancePct + 1e-9 };
}

/** The hold snapshot for a bill. */
export function holdPayload(b: PurchaseBill, tolerancePct: number): PaymentHoldPayload {
  const db = getDb();
  const grn = db.grns[b.grnId];
  const po = grn?.poId ? db.purchaseOrders[grn.poId] : undefined;
  const lines = (grn?.lines ?? []).map((l): PaymentHoldLine => {
    const pl = po?.lines.find((x) => x.itemId === l.itemId && x.gradeId === l.gradeId);
    const line: PaymentHoldLine = {
      itemId: l.itemId, gradeId: l.gradeId, name: (l.gradeId ? db.grades[l.gradeId]?.name : undefined) ?? db.items[l.itemId]?.name ?? l.itemId,
      poRate: pl?.rate, grnQty: l.qty, grnRate: l.rate, grnValue: round2(l.qty * l.rate),
    };
    if (line.gradeId === undefined) delete line.gradeId;
    if (line.poRate === undefined) delete line.poRate;
    return line;
  });
  const { diff, diffPct } = billDifference(b, tolerancePct);
  const p: PaymentHoldPayload = {
    billId: b.id, billNo: b.billNo, supplierInvoiceNo: b.supplierInvoiceNo, dealerName: db.parties[b.supplierId]?.name ?? b.supplierId,
    grnNo: grn?.grnNo ?? b.grnId, poNo: po?.poNo, lines, grnAmount: b.grnAmount, billedTaxable: b.taxable, billTotal: b.total,
    diff, diffPct, tolerancePct,
  };
  if (p.supplierInvoiceNo === undefined) delete p.supplierInvoiceNo;
  if (p.poNo === undefined) delete p.poNo;
  return p;
}

export interface BillHoldState {
  onHold: boolean;
  /** The latest hold's status; absent when the bill never had one. */
  status?: ApprovalStatus;
  approvalId?: string;
  reason?: string;
  diff?: number;
  diffPct?: number;
}

/** Hold state of a bill, from its latest PAYMENT_HOLD approval. */
export function billHoldState(billId: string): BillHoldState {
  const last = latestHold(PAYMENT_HOLD_KIND, billId);
  if (!last) return { onHold: false };
  const p = last.payload as PaymentHoldPayload | undefined;
  const s: BillHoldState = { onHold: last.status !== 'APPROVED', status: last.status, approvalId: last.id, reason: last.reason, diff: p?.diff, diffPct: p?.diffPct };
  for (const k of Object.keys(s) as (keyof BillHoldState)[]) if (s[k] === undefined) delete s[k];
  return s;
}

export const isBillOnHold = (billId: string): boolean => billHoldState(billId).onHold;

/** Throws PaymentHoldError when the bill can't be paid. */
export function assertBillPayable(billId: string): void {
  const s = billHoldState(billId);
  if (!s.onHold) return;
  const no = getDb().bills[billId]?.billNo ?? 'This bill';
  throw new PaymentHoldError(s.status === 'REJECTED'
    ? `${no}: the Plant Head rejected its difference from the GRN; it can't be paid`
    : `${no} is on payment hold until the Plant Head approves its difference from the GRN`, { billId, status: s.status });
}
