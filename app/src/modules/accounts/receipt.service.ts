/**
 * Receipt vouchers (Maharishi parity ticket 07, story 35). Money in from a customer or scrap buyer:
 * Dr Cash / Bank, Cr the party. A receipt is adjusted against specific open invoices (Tax invoices or
 * Scrap sales) or kept on account. An invoice's received amount is the sum of the posted receipts
 * adjusted against it; nothing is copied onto the invoice.
 */
import { AppError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { round2 } from '@/lib/gst';
import { istAt, nowIso } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { validatePayment } from '@/modules/procurement/logic';
import type { Invoice, PaymentMode } from '@/types';
import { paymentAccountId } from './purchase.postings';
import { ACCOUNTS_ROLES, getAccount, partyAccountId, postEntries, validateEntries } from './service';
import type { ReceiptAdjustment, ReceiptInfo, Voucher } from './types';

/** An adjustment would take an invoice past its outstanding amount, or past the receipt itself. */
export class OverAdjustedError extends AppError {
  constructor(message: string, details?: unknown) {
    super('OVER_ADJUSTED', message, details);
  }
}

/** Receipts still standing against an invoice (cancelled receipts no longer count). */
function receiptsFor(invoiceId: string): { voucher: Voucher; amount: number }[] {
  const out: { voucher: Voucher; amount: number }[] = [];
  for (const v of Object.values(getDb().vouchers ?? {})) {
    if (v.type !== 'RV' || v.status !== 'POSTED' || !v.receipt) continue;
    for (const a of v.receipt.adjustments) if (a.invoiceId === invoiceId) out.push({ voucher: v, amount: a.amount });
  }
  return out.sort((a, b) => a.voucher.date.localeCompare(b.voucher.date) || (a.voucher.no ?? '').localeCompare(b.voucher.no ?? ''));
}

export interface InvoiceBalance {
  invoiceId: string;
  invoiceNo: string;
  kind: Invoice['kind'];
  date: string;
  status: Invoice['status'];
  total: number;
  received: number;
  /** Zero for a cancelled invoice. */
  outstanding: number;
  receipts: { voucherId: string; no?: string; date: string; amount: number }[];
}

function balanceOf(inv: Invoice): InvoiceBalance {
  const rs = receiptsFor(inv.id);
  const received = round2(rs.reduce((s, r) => s + r.amount, 0));
  return {
    invoiceId: inv.id, invoiceNo: inv.invoiceNo, kind: inv.kind, date: inv.date, status: inv.status, total: inv.total, received,
    outstanding: inv.status === 'CANCELLED' ? 0 : Math.max(0, round2(inv.total - received)),
    receipts: rs.map((r) => ({ voucherId: r.voucher.id, no: r.voucher.no, date: r.voucher.date, amount: r.amount })),
  };
}

/** Received and outstanding amounts of an invoice, with the receipts behind them. */
export function invoiceBalance(invoiceId: string): InvoiceBalance {
  const inv = getDb().invoices[invoiceId];
  if (!inv || inv.plant !== activePlant()) throw new NotFoundError(`Invoice ${invoiceId} not found`);
  return balanceOf(inv);
}

/** A party's active invoices with something still outstanding, oldest first. */
export function openInvoices(partyId: string): InvoiceBalance[] {
  const plant = activePlant();
  return Object.values(getDb().invoices)
    .filter((i) => i.plant === plant && i.customerId === partyId && i.status === 'ACTIVE')
    .map(balanceOf)
    .filter((b) => b.outstanding > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.invoiceNo.localeCompare(b.invoiceNo));
}

export interface ReceiptInput {
  /** The customer or scrap buyer paying. */
  partyId: string;
  /** YYYY-MM-DD (IST). */
  date: string;
  /** Cash receipts debit Cash; UPI, NEFT and cheque debit Bank. */
  mode: PaymentMode;
  reference?: string;
  amount: number;
  narration?: string;
  /** Invoices this receipt settles; whatever is left stays on account. */
  adjustments?: { invoiceId: string; amount: number }[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const paise = (n: number) => Math.round(n * 100);

/** Record and post a Receipt voucher (PLX/RV/26-27/0001). */
export function createReceipt(input: ReceiptInput): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Receipt date is required', { field: 'date' });
  const party = getDb().parties[input.partyId];
  if (!party || party.plant !== plant) throw new ValidationError('Pick a customer or scrap buyer', { field: 'partyId' });
  const account = getAccount(partyAccountId(party.id));
  if (account.head !== 'SUNDRY_DEBTORS') throw new ValidationError(`${party.name} is not a customer or scrap buyer`, { field: 'partyId' });
  validatePayment({ amount: input.amount, mode: input.mode, reference: input.reference });

  const adjustments: ReceiptAdjustment[] = [];
  const seen = new Set<string>();
  for (const [i, a] of (input.adjustments ?? []).entries()) {
    if (!a.amount) continue;
    const inv = getDb().invoices[a.invoiceId];
    if (!inv || inv.plant !== plant || inv.customerId !== party.id) throw new ValidationError(`Adjustment ${i + 1}: not an invoice of ${party.name}`, { field: `adjustments.${i}.invoiceId` });
    if (inv.status !== 'ACTIVE') throw new ValidationError(`${inv.invoiceNo} is cancelled`, { field: `adjustments.${i}.invoiceId` });
    if (seen.has(inv.id)) throw new ValidationError(`${inv.invoiceNo} is adjusted twice`, { field: `adjustments.${i}.invoiceId` });
    seen.add(inv.id);
    if (a.amount < 0) throw new ValidationError(`Adjustment ${i + 1}: amount cannot be negative`, { field: `adjustments.${i}.amount` });
    const { outstanding } = balanceOf(inv);
    if (paise(a.amount) > paise(outstanding)) {
      throw new OverAdjustedError(`${inv.invoiceNo} has only ${outstanding.toFixed(2)} outstanding`, { invoiceId: inv.id, outstanding, field: `adjustments.${i}.amount` });
    }
    adjustments.push({ invoiceId: inv.id, invoiceNo: inv.invoiceNo, amount: round2(a.amount) });
  }
  const adjusted = adjustments.reduce((s, a) => s + paise(a.amount), 0);
  if (adjusted > paise(input.amount)) {
    throw new OverAdjustedError(`Adjustments (${(adjusted / 100).toFixed(2)}) exceed the receipt (${input.amount.toFixed(2)})`, { field: 'amount' });
  }

  const reference = input.reference?.trim() || undefined;
  const narration = input.narration?.trim()
    || `Receipt from ${party.name} · ${input.mode}${reference ? ` ${reference}` : ''}${adjustments.length ? ` · against ${adjustments.map((a) => a.invoiceNo).join(', ')}` : ''}`;
  const lines = validateEntries(plant, [
    { accountId: paymentAccountId(plant, input.mode), debit: input.amount, narration },
    { accountId: partyAccountId(party.id), credit: input.amount, narration },
  ]);
  const receipt: ReceiptInfo = { partyId: party.id, mode: input.mode, reference, adjustments, onAccount: (paise(input.amount) - adjusted) / 100 };
  if (!receipt.reference) delete receipt.reference;

  return transact((db) => {
    const id = newId('vch');
    const no = docNumber.next(plant, 'RV', istAt(input.date, 12));
    const at = nowIso();
    const v: Voucher = { id, plant, type: 'RV', no, date: input.date, status: 'POSTED', lines, narration, createdBy: role, createdAt: at, postedAt: at, receipt };
    db.vouchers[id] = v;
    postEntries({ plant, date: v.date, source: { type: 'RV', id, no }, entries: lines });
    return db.vouchers[id];
  });
}

/**
 * A cancelled invoice releases the receipts adjusted against it (called on `invoice.cancelled`): each adjustment moves
 * to the receipt's on-account amount and is kept under `released`. The receipt and its postings stay as they are
 * (Dr Cash/Bank, Cr party), so the party's statement is unchanged by the release; the invoice's own reversal does the rest.
 */
export function releaseReceipts(invoiceId: string): void {
  const rs = receiptsFor(invoiceId);
  if (!rs.length) return;
  const at = nowIso();
  transact((db) => {
    for (const id of new Set(rs.map((r) => r.voucher.id))) {
      const rec = db.vouchers[id].receipt!;
      const out = rec.adjustments.filter((a) => a.invoiceId === invoiceId);
      rec.adjustments = rec.adjustments.filter((a) => a.invoiceId !== invoiceId);
      rec.onAccount = (paise(rec.onAccount) + out.reduce((s, a) => s + paise(a.amount), 0)) / 100;
      rec.released = [...(rec.released ?? []), ...out.map((a) => ({ ...a, at }))];
    }
  });
}
