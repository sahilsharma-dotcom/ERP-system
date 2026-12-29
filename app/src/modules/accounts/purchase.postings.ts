/**
 * Automatic postings from purchases (Maharishi parity ticket 06, stories 34, 38, 39, 43).
 * Called from this module's event listeners (register.postings.ts); procurement knows nothing of accounts.
 * Every function joins the caller's transaction and is idempotent: a document that already has its
 * posting set is skipped, so a backfill seed can call them over existing bills safely.
 */
import { docNumber } from '@/lib/docNumber';
import { istAt } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { currentRole } from '@/store/session';
import type { PaymentMode, PlantCode, PurchaseBill, RoleCode } from '@/types';
import { partyAccountId, postEntries, stdAccountId, validateEntries, type EntryInput } from './service';
import type { Posting, Voucher } from './types';

/** Source type of a bill's posting set: PB (supplier invoice) or SIV (self-invoice). */
export const billSourceType = (b: PurchaseBill): 'PB' | 'SIV' => (b.kind === 'SELF_INVOICE' ? 'SIV' : 'PB');

/** True once a posting set exists for this source document. */
export function hasPostings(sourceType: string, sourceId: string): boolean {
  return Object.values(getDb().postings ?? {}).some((p) => p.source.type === sourceType && p.source.id === sourceId);
}

/**
 * Post a Purchase bill.
 * - Supplier invoice: Dr Purchases (taxable) + Dr CGST/SGST/IGST Input, Cr supplier (bill total).
 * - Self-invoice (RCM): Dr Purchases, Cr supplier (taxable); Dr GST Input, Cr RCM Payable (the tax).
 */
export function postPurchaseBill(billId: string): Posting[] {
  const b = getDb().bills[billId];
  if (!b) return [];
  const type = billSourceType(b);
  if (hasPostings(type, b.id)) return [];
  const ref = b.supplierInvoiceNo ? ` (dealer inv ${b.supplierInvoiceNo})` : '';
  const narration = `${type === 'SIV' ? 'Self-invoice' : 'Purchase bill'} ${b.billNo}${ref}`;
  const plant = b.plant;
  const tax: EntryInput[] = [
    { accountId: stdAccountId(plant, 'CGST_IN'), debit: b.cgst },
    { accountId: stdAccountId(plant, 'SGST_IN'), debit: b.sgst },
    { accountId: stdAccountId(plant, 'IGST_IN'), debit: b.igst },
  ].filter((e) => (e.debit ?? 0) > 0);
  const taxTotal = tax.reduce((s, e) => s + Math.round((e.debit ?? 0) * 100), 0) / 100;
  // Under RCM the dealer is owed the taxable value only (b.total = taxable); the tax is our own liability.
  const entries: EntryInput[] = [
    { accountId: stdAccountId(plant, 'PURCHASES'), debit: b.taxable },
    ...tax,
    { accountId: partyAccountId(b.supplierId), credit: b.total },
  ];
  if (b.rcm && taxTotal > 0) entries.push({ accountId: stdAccountId(plant, 'RCM_PAYABLE'), credit: taxTotal });
  return postEntries({
    plant, date: b.date, source: { type, id: b.id, no: b.billNo },
    entries: entries.map((e) => ({ ...e, narration })),
  });
}

/** Cash pays from Cash; UPI, NEFT and cheque from Bank. */
export const paymentAccountId = (plant: PlantCode, mode: PaymentMode | string): string =>
  stdAccountId(plant, mode === 'CASH' ? 'CASH' : 'BANK');

/**
 * The Payment voucher already raised for `bill.payments[index]`, if any: one raised from the bill payment
 * itself (`origin`), or a Payment voucher entered against the party that adjusted it (ticket 08).
 */
export function paymentVoucherFor(billId: string, index: number): Voucher | undefined {
  return Object.values(getDb().vouchers ?? {}).find(
    (v) => v.type === 'PV' && ((v.origin?.id === billId && v.origin.paymentIndex === index)
      || !!v.payment?.adjustments.some((a) => a.type !== 'DE' && a.id === billId && a.paymentIndex === index)),
  );
}

/**
 * A payment recorded on a Purchase bill becomes a posted Payment voucher (PLX/PV/26-27/0001):
 * Dr supplier, Cr Cash or Bank by mode. The voucher's `origin` points at the bill and payment index.
 * `createdBy` defaults to the session role; seeds running logged out pass it explicitly.
 */
export function postBillPayment(billId: string, index: number, opts: { createdBy?: RoleCode } = {}): Voucher | undefined {
  const b = getDb().bills[billId];
  const pay = b?.payments[index];
  if (!b || !pay) return undefined;
  const existing = paymentVoucherFor(billId, index);
  if (existing) return existing;
  const plant = b.plant;
  const narration = `Payment against ${b.billNo} · ${pay.mode}${pay.reference ? ` ${pay.reference}` : ''}`;
  const lines = validateEntries(plant, [
    { accountId: partyAccountId(b.supplierId), debit: pay.amount, narration },
    { accountId: paymentAccountId(plant, pay.mode), credit: pay.amount, narration },
  ]);
  return transact((db) => {
    const id = newId('vch');
    const no = docNumber.next(plant, 'PV', istAt(pay.date, 12));
    const v: Voucher = {
      id, plant, type: 'PV', no, date: pay.date, status: 'POSTED', lines, narration,
      createdBy: opts.createdBy ?? currentRole(), createdAt: pay.at, postedAt: pay.at,
      origin: { type: billSourceType(b), id: b.id, no: b.billNo, paymentIndex: index },
    };
    db.vouchers[id] = v;
    postEntries({ plant, date: v.date, source: { type: 'PV', id, no }, entries: lines });
    return db.vouchers[id];
  });
}
