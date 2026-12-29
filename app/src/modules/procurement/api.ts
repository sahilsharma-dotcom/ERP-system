// Owned by the procurement lane. Thin async wrappers (apiCall) over this module's service functions.
import { apiCall } from '@/api/client';
import * as s from './service';
import { billHoldState } from './paymentHold';
import type { Deduction, PaymentMode } from '@/types';

export const procurementApi = {
  // S-11 weighbridge
  weighbridgeQueue: () => apiCall(() => s.weighbridgeQueue()),
  recordGross: (receiptId: string, kg: number) => apiCall(() => s.recordGross(receiptId, kg)),
  markUnloaded: (receiptId: string) => apiCall(() => s.markUnloaded(receiptId)),
  recordTare: (receiptId: string, kg: number) => apiCall(() => s.recordTare(receiptId, kg)),
  weighSlip: (receiptId: string) => apiCall(() => s.weighSlip(receiptId)),
  // S-12 / S-13
  saveSorting: (receiptId: string, kgByGrade: Record<string, number>) => apiCall(() => s.saveSorting(receiptId, kgByGrade)),
  saveDeductions: (receiptId: string, d: Record<string, Partial<Deduction>>) => apiCall(() => s.saveDeductions(receiptId, d)),
  // S-14 / S-15
  rateContext: (receiptId: string) => apiCall(() => s.rateContext(receiptId)),
  lastRates: (dealerId: string, gradeId: string, n = 5) => apiCall(() => s.lastRates(dealerId, gradeId, n)),
  todayAverageRate: (gradeId: string) => apiCall(() => s.todayAverageRate(gradeId)),
  submitRates: (receiptId: string, rates: Record<string, number>, remarks?: Record<string, string>) => apiCall(() => s.submitRates(receiptId, rates, remarks)),
  approveScrapRate: (approvalId: string, rates?: Record<string, number>) => apiCall(() => s.approveScrapRate(approvalId, rates)),
  rejectScrapRate: (approvalId: string, reason: string) => apiCall(() => s.rejectScrapRate(approvalId, reason)),
  // S-16 / S-17
  billPreview: (receiptId: string) => apiCall(() => s.billPreview(receiptId)),
  createBill: (receiptId: string, input?: s.BillInput) => apiCall(() => s.createBill(receiptId, input)),
  recordPayment: (billId: string, p: { amount: number; mode: PaymentMode | string; reference?: string; date?: string }) => apiCall(() => s.recordPayment(billId, p)),
  /** Reverse a recorded payment (review fix, story 24); Accounts cancels the Payment voucher it raised. */
  reversePayment: (billId: string, index: number, reason?: string) => apiCall(() => s.reverseBillPayment(billId, index, reason)),
  dues: (f?: { dealerId?: string; includePaid?: boolean }) => apiCall(() => s.listDues(f)),
  // S-18
  receipts: (f?: s.ReceiptFilter) => apiCall(() => s.listReceipts(f)),
  receipt: (id: string) => apiCall(() => s.getReceipt(id)),
  summary: () => apiCall(() => s.receiptSummary()),
  // S-19
  dealers: (q?: string) => apiCall(() => s.listDealers(q)),
  dealer: (id: string) => apiCall(() => s.dealerDetail(id)),
  dealerStats: (id: string, on?: string) => apiCall(() => s.dealerStats(id, on)),
  // Documents
  purchaseOrder: (id: string) => apiCall(() => s.getPurchaseOrder(id)),
  grn: (id: string) => apiCall(() => s.getGrn(id)),
  bill: (id: string) => apiCall(() => s.getBill(id)),
  /** Ticket 17: payment-hold state of a bill (from its latest PAYMENT_HOLD approval). */
  paymentHold: (billId: string) => apiCall(() => { s.getBill(billId); return billHoldState(billId); }),
};

/** S-10 gate IN, exposed as `api.gate.truckIn` / `api.gate.insideScrap`. */
export const gateInwardApi = {
  truckIn: (input: s.TruckInInput) => apiCall(() => s.truckIn(input)),
  insideScrap: () => apiCall(() => s.listInside()),
};
