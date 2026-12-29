/**
 * Payment voucher against bills (Maharishi parity ticket 08, story 33).
 *
 * An Accountant pays a supplier or service vendor and adjusts the payment against specific open
 * Purchase bills (PB / SIV) or Direct Expense vouchers (DE); the remainder stays on account.
 *
 * One record of money out: a bill adjustment is recorded through procurement's `recordPayment`
 * (so bill status, SR status and any payment-hold guard follow exactly as for a bill payment).
 * The voucher is stored first with the bill's next payment index on its adjustment, so the
 * `bill.paymentRecorded` listener (`postBillPayment`) finds this voucher via `paymentVoucherFor`
 * and raises no second PV. The voucher then posts one set of entries for its whole amount.
 */
import { NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { istAt, nowIso } from '@/lib/time';
import { round2 } from '@/lib/gst';
import { formatINR } from '@/lib/format';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { PaymentMode, PurchaseBill } from '@/types';
import { billBalance, billPaid, recordPayment } from '@/modules/procurement/service';
import { validatePayment } from '@/modules/procurement/logic';
import { assertBillPayable } from '@/modules/procurement/paymentHold';
import { billSourceType, paymentAccountId } from './purchase.postings';
import { ACCOUNTS_ROLES, getAccount, partyAccountId, postEntries, validateEntries } from './service';
import type { OpenItem, PayableType, PaymentAdjustment, PaymentDetail, Voucher } from './types';

const paise = (n: number) => Math.round(n * 100);

/** Amount of a DE voucher owed to the party: what its lines credit to the party account. */
const expenseOwed = (v: Voucher, partyAccount: string): number =>
  round2(v.lines.filter((l) => l.accountId === partyAccount).reduce((s, l) => s + l.credit, 0));

/** What posted Payment vouchers have adjusted against a DE voucher. */
function expenseAdjusted(deId: string): number {
  let p = 0;
  for (const v of Object.values(getDb().vouchers ?? {})) {
    if (v.type !== 'PV' || v.status !== 'POSTED' || !v.payment) continue;
    for (const a of v.payment.adjustments) if (a.type === 'DE' && a.id === deId) p += paise(a.amount);
  }
  return p / 100;
}

const billItem = (b: PurchaseBill): OpenItem => ({
  type: billSourceType(b), id: b.id, no: b.billNo, date: b.date, dueDate: b.dueDate, billRef: b.supplierInvoiceNo,
  total: b.total, adjusted: billPaid(b), outstanding: billBalance(b),
});

/** A posted DE voucher as an item owed to `partyId`, or undefined when it owes the party nothing. */
function expenseItem(v: Voucher, partyId: string): OpenItem | undefined {
  const total = expenseOwed(v, partyAccountId(partyId));
  if (total <= 0) return undefined;
  const adjusted = expenseAdjusted(v.id);
  // A DE has no due date of its own: it is due on its bill date.
  const item: OpenItem = {
    type: 'DE', id: v.id, no: v.no ?? v.id, date: v.date, dueDate: v.expense?.billDate ?? v.date, billRef: v.expense?.billNo,
    total, adjusted, outstanding: round2(total - adjusted),
  };
  if (item.billRef === undefined) delete item.billRef;
  return item;
}

const postedExpenses = (plant: string): Voucher[] =>
  Object.values(getDb().vouchers ?? {}).filter((v) => v.plant === plant && v.type === 'DE' && v.status === 'POSTED');

/** All bills and DE vouchers of a party at the active plant, open or not. */
function partyItems(partyId: string): OpenItem[] {
  const db = getDb();
  const plant = activePlant();
  const bills = Object.values(db.bills ?? {}).filter((b) => b.plant === plant && b.supplierId === partyId).map(billItem);
  const des = postedExpenses(plant).map((v) => expenseItem(v, partyId)).filter((x): x is OpenItem => !!x);
  return [...des, ...bills].map((x) => (x.billRef === undefined ? (delete x.billRef, x) : x));
}

/**
 * Posted Direct expense vouchers of a plant with something still owed to their party (the `openItems` rule), each
 * with its party. Payables alongside Purchase bills: the payment run and the payment-due tasks list them.
 */
export function openExpenses(plant: string): (OpenItem & { partyId: string })[] {
  return postedExpenses(plant).flatMap((v) => {
    const partyId = v.expense?.billFrom.partyId;
    const item = partyId ? expenseItem(v, partyId) : undefined;
    return item && item.outstanding > 0.001 ? [{ ...item, partyId: partyId! }] : [];
  });
}

/** Open bills and expense vouchers of a party, oldest first, with outstanding amounts. */
export function openItems(partyId: string): OpenItem[] {
  const p = getDb().parties[partyId];
  if (!p || p.plant !== activePlant()) throw new NotFoundError(`Party ${partyId} not found`);
  return partyItems(partyId)
    .filter((x) => x.outstanding > 0.001)
    .sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
}


// ───────────────────────────── Payment voucher ─────────────────────────────

export interface PaymentInput {
  partyId: string;
  /** YYYY-MM-DD (IST). */
  date: string;
  mode: PaymentMode;
  /** UTR / cheque no / UPI ref. Required unless CASH. */
  reference?: string;
  /** Cash or Bank account to credit. Defaults by mode: Cash for CASH, Bank otherwise. */
  accountId?: string;
  amount: number;
  /** Amounts set against the party's open items; the rest stays on account. */
  adjustments: { type: PayableType; id: string; amount: number }[];
  narration?: string;
  /** Post now (default) or keep as an OPEN draft (payment run, ticket 17). */
  post?: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const adjError = (message: string) => new ValidationError(message, { field: 'adjustments' });

/** Check adjustments against the party's outstanding items; returns them with doc numbers. Throws ValidationError. */
function checkAdjustments(partyId: string, amount: number, adjustments: PaymentInput['adjustments']): PaymentAdjustment[] {
  const items = new Map(partyItems(partyId).map((x) => [`${x.type}:${x.id}`, x]));
  const seen = new Set<string>();
  let total = 0;
  const out = adjustments.map((a) => {
    const key = `${a.type}:${a.id}`;
    const item = items.get(key);
    if (!item) throw adjError('An adjusted bill does not belong to this party');
    if (seen.has(key)) throw adjError(`${item.no} is adjusted twice`);
    if (item.type !== 'DE') assertBillPayable(item.id); // ticket 17: payment hold
    seen.add(key);
    if (typeof a.amount !== 'number' || !Number.isFinite(a.amount) || a.amount <= 0) throw adjError(`Adjustment against ${item.no} must be more than ₹0`);
    if (paise(a.amount) / 100 !== a.amount) throw adjError(`Adjustment against ${item.no} can have at most 2 decimals`);
    if (paise(a.amount) > paise(item.outstanding)) throw adjError(`${item.no}: adjustment ${formatINR(a.amount)} is more than its outstanding ${formatINR(item.outstanding)}`);
    total += paise(a.amount);
    return { type: item.type, id: item.id, no: item.no, amount: a.amount };
  });
  if (total > paise(amount)) throw adjError(`Adjustments (${formatINR(total / 100)}) are more than the voucher amount (${formatINR(amount)})`);
  return out;
}

function narrationFor(d: PaymentDetail, partyName: string, extra?: string): string {
  const parts = [`Payment to ${partyName}`, `${d.mode}${d.reference ? ` ${d.reference}` : ''}`];
  if (d.adjustments.length) parts.push(`against ${d.adjustments.map((a) => a.no).join(', ')}`);
  if (d.onAccount > 0) parts.push(`${formatINR(d.onAccount)} on account`);
  if (extra) parts.push(extra);
  return parts.join(' · ');
}

/**
 * Record a Payment voucher to a supplier or service vendor (story 33): Dr party, Cr Cash/Bank for the
 * whole amount, adjusted against open bills / expense vouchers, the remainder on account.
 */
export function createPayment(input: PaymentInput): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Voucher date is required', { field: 'date' });
  const party = getDb().parties[input.partyId];
  if (!party || party.plant !== plant) throw new ValidationError('Pick a party', { field: 'partyId' });
  validatePayment(input);
  const accountId = input.accountId || paymentAccountId(plant, input.mode);
  const acc = getAccount(accountId);
  if (acc.head !== 'BANK_CASH') throw new ValidationError('Pay from a Cash or Bank account', { field: 'accountId' });
  const adjustments = checkAdjustments(input.partyId, input.amount, input.adjustments ?? []);
  const adjusted = adjustments.reduce((s, a) => s + paise(a.amount), 0);
  const detail: PaymentDetail = {
    partyId: party.id, mode: input.mode, reference: input.reference?.trim() || undefined, accountId,
    amount: input.amount, adjustments, onAccount: (paise(input.amount) - adjusted) / 100,
  };
  if (!detail.reference) delete detail.reference;
  const narration = narrationFor(detail, party.name, input.narration?.trim() || undefined);
  const lines = validateEntries(plant, [
    { accountId: partyAccountId(party.id), debit: input.amount, narration },
    { accountId, credit: input.amount, narration },
  ], { requireActive: true });
  return transact((db) => {
    const id = newId('vch');
    const v: Voucher = { id, plant, type: 'PV', date: input.date, status: 'OPEN', lines, narration, createdBy: role, createdAt: nowIso(), payment: detail };
    db.vouchers[id] = v;
    if (input.post !== false) postPaymentVoucher(id);
    return db.vouchers[id];
  });
}

/**
 * Post an OPEN Payment voucher: each bill adjustment is recorded on the bill through procurement's
 * `recordPayment` (claiming this voucher, so no second PV is raised), then one posting set for the voucher.
 */
export function postPayment(id: string): Voucher {
  requireRole(...ACCOUNTS_ROLES);
  return transact(() => postPaymentVoucher(id));
}

function postPaymentVoucher(id: string): Voucher {
  const v0 = getDb().vouchers[id];
  if (!v0 || v0.plant !== activePlant() || v0.type !== 'PV' || !v0.payment) throw new NotFoundError(`Payment voucher ${id} not found`);
  if (v0.status !== 'OPEN') throw new ValidationError(`${v0.no ?? 'This voucher'} is already ${v0.status.toLowerCase()}`);
  // Outstanding may have moved since the draft was saved.
  checkAdjustments(v0.payment.partyId, v0.payment.amount, v0.payment.adjustments);
  return transact((db) => {
    const v = db.vouchers[id];
    const d = v.payment!;
    for (const a of d.adjustments) {
      if (a.type === 'DE') continue;
      // Claim the bill's next payment index before recording it: postBillPayment then finds this voucher.
      a.paymentIndex = db.bills[a.id].payments.length;
      recordPayment(a.id, { amount: a.amount, mode: d.mode, reference: d.reference, date: v.date });
    }
    const no = docNumber.next(v.plant, 'PV', istAt(v.date, 12));
    v.no = no;
    v.status = 'POSTED';
    v.postedAt = nowIso();
    postEntries({ plant: v.plant, date: v.date, source: { type: 'PV', id, no }, entries: v.lines });
    return db.vouchers[id];
  });
}
