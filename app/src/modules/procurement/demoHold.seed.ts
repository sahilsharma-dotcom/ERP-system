/**
 * Demo payment hold (review fix). The procurement seed writes bills straight into the store, so `bill.created` never
 * fires for them and Demo data had no payment hold. This seed bills the demo's one Approved (unbilled) PLX receipt
 * through the real `createBill`, billed 3% above its GRN value: `bill.created` fires, Accounts posts the bill and the
 * `bill.paymentHold` rule raises a PENDING payment hold for the Plant Head. Runs after the accounts demo (order 100).
 */
import type { SeedContext } from '@/data/seed.registry';
import { round2 } from '@/lib/gst';
import { getSession, setSession } from '@/store/session';
import type { DbDraft } from '@/store/db';
import { createBill, grnAmount } from './service';

/** Billed taxable over GRN value: beyond the default 1% tolerance. */
const OVER_GRN = 1.03;

export function buildDemoPaymentHold(db: DbDraft, ctx: SeedContext): void {
  const r = Object.values(db.scrapReceipts)
    .filter((x) => x.plant === 'PLX' && x.status === 'APPROVED' && !x.billId && x.grnId && db.parties[x.dealerId]?.gstRegistered)
    .sort((a, b) => a.inAt.localeCompare(b.inAt))[0];
  const grn = r?.grnId ? db.grns[r.grnId] : undefined;
  if (!r || !grn) return;
  const grnValue = grnAmount(grn);
  const prev = getSession();
  setSession({ plant: 'PLX', role: 'PO' });
  try {
    createBill(r.id, { supplierInvoiceNo: 'INV/2291', supplierInvoiceDate: ctx.today, date: ctx.today, amount: round2(grnValue * OVER_GRN) });
  } finally {
    setSession(prev);
  }
}
