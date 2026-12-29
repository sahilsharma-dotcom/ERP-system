/**
 * Voucher actions (Maharishi parity ticket 05, stories 21–24): delete an Open voucher, cancel a Posted one
 * (reversing postings, never deletion), attach scanned bills, Copy From an earlier voucher, and raise
 * Debit/Credit notes against a posted voucher.
 */
import { InvalidTransitionError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { formatINR } from '@/lib/format';
import { istAt, nowIso } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { currentRole, requireRole } from '@/store/session';
import { reverseBillPayment } from '@/modules/procurement/service';
import { ACCOUNTS_ROLES, getVoucher, listVouchers, postEntries, validateEntries, type EntryInput } from './service';
import type { ExpenseInput } from './expense.service';
import { paymentVoucherFor } from './purchase.postings';
import type { ExpenseLineInput, Voucher, VoucherType } from './types';
import type { NoteType, VoucherAttachment } from './voucher.actions.types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Source types whose vouchers are themselves vouchers (as opposed to PB, SIV, INV...). */
const VOUCHER_TYPES: readonly string[] = ['JV', 'DE', 'PV', 'RV', 'DBN', 'CRN'] satisfies VoucherType[];
/** A Payment voucher raised by a bill payment has the bill as origin; cancelling it reverses that payment. */
const BILL_TYPES: readonly string[] = ['PB', 'SIV'];

/** The bill payments a Payment voucher recorded: its bill adjustments, or the one bill payment that raised it. */
export function billPaymentsOf(v: Voucher): { billId: string; index: number }[] {
  if (v.type !== 'PV') return [];
  if (v.origin && BILL_TYPES.includes(v.origin.type) && v.origin.paymentIndex !== undefined) return [{ billId: v.origin.id, index: v.origin.paymentIndex }];
  return (v.payment?.adjustments ?? [])
    .filter((a) => a.type !== 'DE' && a.paymentIndex !== undefined)
    .map((a) => ({ billId: a.id, index: a.paymentIndex! }));
}

const label = (v: Voucher) => v.no ?? 'This voucher';

/** Delete an Open voucher (it has no postings). Posted vouchers can only be cancelled. */
export function deleteVoucher(id: string): void {
  requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(id);
  if (v.status !== 'OPEN') {
    throw new InvalidTransitionError(v.status === 'POSTED'
      ? `${label(v)} is posted and can only be cancelled`
      : `${label(v)} is ${v.status.toLowerCase().replace('_', ' ')} and cannot be deleted`);
  }
  transact((db) => {
    delete db.vouchers[id];
  });
}

/**
 * Cancel a Posted voucher with a reason. Its postings stay; a reversing posting is written for each one
 * (same date and source, so the statement shows both and nets to zero for the voucher).
 */
export function cancelVoucher(id: string, reason: string): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  const why = reason?.trim();
  if (!why) throw new ValidationError('Give a reason for cancelling', { field: 'reason' });
  const v = getVoucher(id);
  if (v.status !== 'POSTED') {
    throw new InvalidTransitionError(v.status === 'OPEN'
      ? `${label(v)} is Open: delete it instead`
      : `${label(v)} is ${v.status.toLowerCase().replace('_', ' ')} and cannot be cancelled`);
  }
  if (v.origin && !VOUCHER_TYPES.includes(v.origin.type) && !(v.type === 'PV' && BILL_TYPES.includes(v.origin.type))) {
    throw new InvalidTransitionError(`${label(v)} was raised from ${v.origin.no ?? v.origin.type}; correct it there`);
  }
  const active = notesAgainst(v.id).filter((n) => n.status === 'POSTED');
  if (active.length) {
    throw new InvalidTransitionError(`Cancel its notes first (${active.map(label).join(', ')})`);
  }
  return transact((db) => {
    writeCancellation(v, why, role);
    // A Payment voucher that paid bills: the bill payments are reversed in procurement, so the bills are due again.
    for (const p of billPaymentsOf(v)) reverseBillPayment(p.billId, p.index, why);
    return db.vouchers[id];
  });
}

/** Write the reversing postings and mark the voucher Cancelled. Joins the caller's transaction; checks nothing. */
export function writeCancellation(v: Voucher, why: string, by: Voucher['createdBy']): void {
  const own = Object.values(getDb().postings)
    .filter((p) => p.source.id === v.id && p.source.type === v.type && !p.reverses)
    .sort((a, b) => a.seq - b.seq);
  transact((db) => {
    if (own.length) {
      const written = postEntries({
        plant: v.plant, date: v.date, source: { type: v.type, id: v.id, no: v.no },
        entries: own.map((p) => ({ accountId: p.accountId, debit: p.credit, credit: p.debit, narration: `Cancelled: ${why}` })),
      });
      written.forEach((p, i) => { db.postings[p.id].reverses = own[i].id; });
    }
    const cur = db.vouchers[v.id];
    cur.status = 'CANCELLED';
    cur.cancelled = { reason: why, by, at: nowIso() };
    emit('voucher.cancelled', { voucherId: v.id });
  });
}

/**
 * Listener for procurement's `bill.paymentReversed`: the Payment voucher that recorded the payment is cancelled with it.
 * Nothing to do when that voucher is already cancelled (the reversal came from `cancelVoucher`). A voucher that paid
 * several bills can't be cancelled for one of them: the reversal is refused (cancel the voucher instead).
 */
export function cancelPaymentVoucherOf(billId: string, index: number): void {
  const v = paymentVoucherFor(billId, index);
  if (!v || v.status !== 'POSTED') return;
  if (billPaymentsOf(v).length > 1 || (v.payment?.adjustments.length ?? 0) > 1 || (v.payment?.onAccount ?? 0) > 0) {
    throw new InvalidTransitionError(`${label(v)} paid more than this bill; cancel the voucher instead`);
  }
  const reason = getDb().bills[billId]?.payments[index]?.reversed?.reason ?? 'Bill payment reversed';
  writeCancellation(v, reason, currentRole());
}

// ───────────────────────────── Debit / Credit notes ─────────────────────────────

const paise = (n: number) => Math.round(n * 100);
const isNote = (v: Voucher) => v.type === 'DBN' || v.type === 'CRN';

/** A voucher's amount: the total of its debit lines. */
export const voucherAmount = (v: Voucher): number => v.lines.reduce((s, l) => s + paise(l.debit), 0) / 100;

/** Debit and Credit notes raised against a voucher (any status), oldest first. */
export function notesAgainst(id: string): Voucher[] {
  return Object.values(getDb().vouchers ?? {})
    .filter((n) => isNote(n) && n.origin?.id === id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export interface NotesSummary {
  /** The original voucher's amount. */
  amount: number;
  notes: Voucher[];
  /** Posted (not cancelled) notes only. */
  notesTotal: number;
  /** Amount after notes. */
  net: number;
}

/** The Cr/Dr Note tab of a voucher: its notes and its net amount after them. */
export function notesOf(id: string): NotesSummary {
  const v = getVoucher(id);
  const notes = notesAgainst(v.id);
  const totalP = notes.filter((n) => n.status === 'POSTED').reduce((s, n) => s + paise(voucherAmount(n)), 0);
  const amountP = paise(voucherAmount(v));
  return { amount: amountP / 100, notes, notesTotal: totalP / 100, net: (amountP - totalP) / 100 };
}

export interface NoteInput {
  type: NoteType;
  /** YYYY-MM-DD, on or after the original's date. */
  date: string;
  /** Note total, at most the original's amount less earlier notes. */
  amount: number;
  narration?: string;
}

/**
 * Split `amountP` (paise) across `weights` (paise) in proportion, to the paisa; the rounding remainder
 * goes to the largest line so the parts add up exactly.
 */
function apportion(weights: number[], amountP: number): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  const parts = weights.map((w) => Math.round((w * amountP) / total));
  const diff = amountP - parts.reduce((s, p) => s + p, 0);
  if (diff) parts[weights.indexOf(Math.max(...weights))] += diff;
  return parts;
}

/**
 * Raise a Debit note (DBN) or Credit note (CRN) against a Posted voucher (story 23). The note is a posted
 * voucher of its own whose `origin` is the original; it posts the original's lines in the reverse direction,
 * scaled to the note amount (so tax is reversed in proportion).
 */
export function raiseNote(originalId: string, input: NoteInput): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(originalId);
  if (input.type !== 'DBN' && input.type !== 'CRN') throw new ValidationError('Pick Debit note or Credit note', { field: 'type' });
  if (isNote(v)) throw new ValidationError('A note cannot be raised against another note');
  if (v.status !== 'POSTED') throw new InvalidTransitionError(`${label(v)} is ${v.status.toLowerCase().replace('_', ' ')}: notes need a posted voucher`);
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Note date is required', { field: 'date' });
  if (input.date < v.date) throw new ValidationError(`Note date cannot be before the voucher date (${v.date})`, { field: 'date' });
  const amountP = paise(Number(input.amount));
  if (!(amountP > 0)) throw new ValidationError('Note amount must be more than 0', { field: 'amount' });
  const { net } = notesOf(v.id);
  if (amountP > paise(net)) {
    throw new ValidationError(`Note amount cannot exceed ${formatINR(net)}, the voucher's amount after earlier notes`, { field: 'amount', max: net });
  }
  const narration = input.narration?.trim() || `${input.type === 'DBN' ? 'Debit' : 'Credit'} note against ${v.no}`;
  const dr = v.lines.filter((l) => l.debit > 0);
  const cr = v.lines.filter((l) => l.credit > 0);
  const drParts = apportion(dr.map((l) => paise(l.debit)), amountP);
  const crParts = apportion(cr.map((l) => paise(l.credit)), amountP);
  // Reverse: the original's debits become credits and vice versa.
  // A line whose share rounds to zero is dropped.
  const entries: EntryInput[] = [
    ...cr.map((l, i): EntryInput => ({ accountId: l.accountId, debit: crParts[i] / 100 })),
    ...dr.map((l, i): EntryInput => ({ accountId: l.accountId, credit: drParts[i] / 100 })),
  ].filter((e) => (e.debit ?? 0) + (e.credit ?? 0) > 0);
  const lines = validateEntries(v.plant, entries);
  return transact((db) => {
    const id = newId('vch');
    const no = docNumber.next(v.plant, input.type, istAt(input.date, 12));
    const at = nowIso();
    const note: Voucher = {
      id, plant: v.plant, type: input.type, no, date: input.date, status: 'POSTED', lines, narration,
      createdBy: role, createdAt: at, postedAt: at, origin: { type: v.type, id: v.id, no: v.no },
    };
    db.vouchers[id] = note;
    postEntries({ plant: v.plant, date: note.date, source: { type: input.type, id, no }, entries: lines.map((l) => ({ ...l, narration })) });
    return db.vouchers[id];
  });
}

// ───────────────────────────── Attachments ─────────────────────────────

export interface AttachmentInput {
  fileName: string;
  size: number;
}

/** Record a scanned bill against a voucher (story 22): file name, size and uploader. The file is not stored. */
export function addAttachment(voucherId: string, input: AttachmentInput): VoucherAttachment {
  const role = requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(voucherId);
  const fileName = input.fileName?.trim();
  if (!fileName) throw new ValidationError('Pick a file to attach', { field: 'fileName' });
  if (!(Number.isFinite(input.size) && input.size >= 0)) throw new ValidationError('File size is missing', { field: 'size' });
  if (v.status === 'CANCELLED') throw new InvalidTransitionError(`${label(v)} is cancelled`);
  return transact((db) => {
    const att: VoucherAttachment = { id: newId('att'), fileName, size: Math.round(input.size), uploadedBy: role, uploadedAt: nowIso() };
    const cur = db.vouchers[v.id];
    cur.attachments = [...(cur.attachments ?? []), att];
    return att;
  });
}

/** Remove an attachment while the voucher is still Open; afterwards it is part of the audit trail. */
export function removeAttachment(voucherId: string, attachmentId: string): void {
  requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(voucherId);
  if (v.status !== 'OPEN') throw new InvalidTransitionError(`${label(v)} is ${v.status.toLowerCase().replace('_', ' ')}: its attachments are kept for audit`);
  transact((db) => {
    const cur = db.vouchers[v.id];
    cur.attachments = (cur.attachments ?? []).filter((a) => a.id !== attachmentId);
  });
}

// ───────────────────────────── Copy From ─────────────────────────────

/** Earlier Direct expenses of a party (Open or Posted, newest first), to Copy From (story 21). */
export function copyCandidates(partyId: string): Voucher[] {
  return listVouchers({ type: 'DE' }).filter((v) => v.status !== 'CANCELLED' && v.expense?.billFrom.partyId === partyId);
}

/** Fields of a saved Direct expense that belong to that one bill and are never copied. */
const PER_BILL = new Set(['billNo', 'billDate', 'billFrom', 'shipFrom', 'debitAccountId', 'creditAccountId', 'inputType', 'lines', 'totals']);
/** Computed per-line amounts: recomputed on save. */
const COMPUTED = new Set(['amount', 'discAmt', 'packAmt', 'taxable', 'taxType', 'cgst', 'sgst', 'igst', 'tax']);

/** What Copy From puts into a new voucher: an ExpenseInput without Doc Date, Bill No or Bill Date. */
export type ExpenseTemplate = Omit<ExpenseInput, 'date' | 'billNo' | 'billDate'> & Record<string, unknown>;

/**
 * A new-voucher template from an earlier Direct expense: party, accounts, input type, narration and item
 * lines, plus any other details stored on the expense (e.g. cost allocation). Never the Doc No, Bill No or dates.
 */
export function copyFrom(sourceId: string): ExpenseTemplate {
  requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(sourceId);
  const x = v.expense;
  if (v.type !== 'DE' || !x) throw new ValidationError('Copy From works on Direct expense vouchers');
  const extras = Object.fromEntries(Object.entries(x).filter(([k]) => !PER_BILL.has(k)));
  const lines = x.lines.map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !COMPUTED.has(k))) as unknown as ExpenseLineInput);
  const t: ExpenseTemplate = {
    ...structuredClone(extras),
    partyId: x.billFrom.partyId, shipFromPartyId: x.shipFrom?.partyId, debitAccountId: x.debitAccountId, creditAccountId: x.creditAccountId,
    inputType: x.inputType, narration: v.narration, lines: structuredClone(lines),
    // Cost allocation (ticket 04) is stored on the voucher, not the expense: carry it as typed (mode + values).
    costAllocation: v.costAllocation ? { mode: v.costAllocation.mode, lines: v.costAllocation.lines.map((l) => ({ costCentreId: l.costCentreId, value: l.value })) } : undefined,
  };
  for (const k of Object.keys(t)) if (t[k] === undefined) delete t[k];
  return t;
}
