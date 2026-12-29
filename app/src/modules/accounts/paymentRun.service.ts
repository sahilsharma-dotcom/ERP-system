/**
 * Payment run (Maharishi parity ticket 17, stories 68–69).
 * An Accountant picks a due date, sees every unpaid Purchase bill due by then grouped by party, ticks some and gets one
 * Payment voucher per party drafted (Open) in one go, adjusted against the ticked bills (payment.service createPayment).
 * Bills on payment hold are listed but can't be ticked. A run whose total is above the plant's threshold raises a
 * PAYMENT_RUN approval and its vouchers wait as Pending approval; approve posts them all in the approval's transaction
 * (any failure rolls every one back), reject removes the drafts so nothing posts.
 */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { round2 } from '@/lib/gst';
import { istAt, nowIso } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { createApproval } from '@/modules/approvals/service';
import { billBalance } from '@/modules/procurement/service';
import { assertBillPayable, billHoldState } from '@/modules/procurement/paymentHold';
import type { ApprovalItem, ApprovalStatus, PaymentMode, PlantCode, PlantSettings } from '@/types';
import { billSourceType } from './purchase.postings';
import { ACCOUNTS_ROLES } from './service';
import { createPayment, openExpenses, postPayment } from './payment.service';
import type { PayableType, Voucher } from './types';
import type { PaymentRun, PaymentRunParty } from './paymentRun.types';

export const PAYMENT_RUN = 'PAYMENT_RUN';
export const PAYMENT_RUN_REF = 'PAYMENT_RUN';
export const DEFAULT_PAYMENT_RUN_THRESHOLD = 500000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const paise = (n: number) => Math.round(n * 100);

// ───────────── threshold ─────────────

export function paymentRunThreshold(plant: PlantCode = activePlant()): number {
  return getDb().settings[plant]?.paymentRunThreshold ?? DEFAULT_PAYMENT_RUN_THRESHOLD;
}

/** Plant Head only. */
export function setPaymentRunThreshold(amount: number): PlantSettings {
  requireRole('PH');
  if (!Number.isFinite(amount) || amount < 0) throw new ValidationError('Threshold must be 0 or more', { field: 'paymentRunThreshold' });
  const plant = activePlant();
  return transact((db) => {
    db.settings[plant] = { ...db.settings[plant]!, paymentRunThreshold: round2(amount) };
    return db.settings[plant]!;
  });
}

// ───────────── candidates ─────────────

export interface RunBill {
  type: PayableType;
  billId: string;
  no: string;
  billRef?: string;
  date: string;
  dueDate: string;
  total: number;
  outstanding: number;
  /** On payment hold (pending, or difference rejected): listed but can't be ticked. */
  held: boolean;
  holdStatus?: ApprovalStatus;
  /** Already adjusted in a draft Payment voucher (Open or Pending approval). */
  drafted: boolean;
}

export interface RunPartyGroup {
  partyId: string;
  partyName: string;
  bills: RunBill[];
  /** Outstanding of the bills that can be ticked. */
  payable: number;
}

export interface RunCandidates {
  dueBy: string;
  parties: RunPartyGroup[];
  payable: number;
  threshold: number;
}

/** Bills and DE vouchers already adjusted by an unposted Payment voucher at the plant. */
function draftedBillIds(plant: PlantCode): Set<string> {
  const ids = new Set<string>();
  for (const v of Object.values(getDb().vouchers ?? {})) {
    if (v.plant !== plant || v.type !== 'PV' || !v.payment || (v.status !== 'OPEN' && v.status !== 'PENDING_APPROVAL')) continue;
    for (const a of v.payment.adjustments) ids.add(a.id);
  }
  return ids;
}

/**
 * Every unpaid bill, and every posted Direct expense with an open balance (due on its bill date), due on or before
 * `dueBy`, grouped by party (by name), oldest due first.
 */
export function paymentRunCandidates(dueBy: string): RunCandidates {
  requireRole(...ACCOUNTS_ROLES);
  if (!dueBy || !DATE_RE.test(dueBy)) throw new ValidationError('Pick a due date', { field: 'dueBy' });
  const db = getDb();
  const plant = activePlant();
  const drafted = draftedBillIds(plant);
  const groups = new Map<string, RunPartyGroup>();
  const add = (partyId: string, row: RunBill) => {
    let g = groups.get(partyId);
    if (!g) groups.set(partyId, (g = { partyId, partyName: db.parties[partyId]?.name ?? partyId, bills: [], payable: 0 }));
    g.bills.push(row);
  };
  for (const b of Object.values(db.bills ?? {})) {
    if (b.plant !== plant || b.dueDate > dueBy) continue;
    const outstanding = billBalance(b);
    if (outstanding <= 0.001) continue;
    const hold = billHoldState(b.id);
    const row: RunBill = {
      type: billSourceType(b), billId: b.id, no: b.billNo, billRef: b.supplierInvoiceNo, date: b.date, dueDate: b.dueDate,
      total: b.total, outstanding, held: hold.onHold, holdStatus: hold.status, drafted: drafted.has(b.id),
    };
    if (row.billRef === undefined) delete row.billRef;
    if (row.holdStatus === undefined) delete row.holdStatus;
    add(b.supplierId, row);
  }
  for (const x of openExpenses(plant)) {
    if (x.dueDate! > dueBy) continue;
    const row: RunBill = {
      type: 'DE', billId: x.id, no: x.no, billRef: x.billRef, date: x.date, dueDate: x.dueDate!, total: x.total, outstanding: x.outstanding,
      held: false, drafted: drafted.has(x.id),
    };
    if (row.billRef === undefined) delete row.billRef;
    add(x.partyId, row);
  }
  const parties = [...groups.values()].sort((a, b) => a.partyName.localeCompare(b.partyName) || a.partyId.localeCompare(b.partyId));
  for (const g of parties) {
    g.bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.no.localeCompare(b.no));
    g.payable = round2(g.bills.filter((x) => !x.held && !x.drafted).reduce((s, x) => s + x.outstanding, 0));
  }
  return { dueBy, parties, payable: round2(parties.reduce((s, g) => s + g.payable, 0)), threshold: paymentRunThreshold(plant) };
}

// ───────────── create / post ─────────────

export interface PaymentRunInput {
  dueBy: string;
  /** Voucher date. */
  date: string;
  mode: PaymentMode;
  /** Reference on every voucher; defaults to the run number. */
  reference?: string;
  /** Cash or Bank account to credit; defaults by mode. */
  accountId?: string;
  billIds: string[];
}

/** Draft one Payment voucher per party against the ticked bills (full outstanding). Over the threshold: raise the approval. */
export function createPaymentRun(input: PaymentRunInput): PaymentRun {
  const role = requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Voucher date is required', { field: 'date' });
  const ids = [...new Set(input.billIds ?? [])];
  if (!ids.length) throw new ValidationError('Tick at least one bill', { field: 'billIds' });
  const view = paymentRunCandidates(input.dueBy);
  const offered = new Map(view.parties.flatMap((g) => g.bills.map((b) => [b.billId, { g, b }] as const)));
  for (const id of ids) {
    const hit = offered.get(id);
    if (!hit) throw new ValidationError('A ticked bill is not unpaid and due by the picked date', { field: 'billIds' });
    assertBillPayable(id);
    if (hit.b.drafted) throw new ValidationError(`${hit.b.no} is already in a draft Payment voucher`, { field: 'billIds' });
  }
  const parties: PaymentRunParty[] = view.parties
    .map((g) => {
      const bills = g.bills.filter((b) => ids.includes(b.billId))
        .map((b) => ({ type: b.type, id: b.billId, no: b.no, dueDate: b.dueDate, amount: b.outstanding }));
      return { partyId: g.partyId, partyName: g.partyName, amount: round2(bills.reduce((s, b) => s + b.amount, 0)), bills };
    })
    .filter((p) => p.bills.length > 0);
  const total = paise(parties.reduce((s, p) => s + p.amount, 0)) / 100;
  const threshold = paymentRunThreshold(plant);

  return transact((db) => {
    db.paymentRuns ??= {};
    const no = docNumber.next(plant, 'PYR', istAt(input.date, 12));
    const reference = input.reference?.trim() || no;
    const run: PaymentRun = {
      id: newId('pyr'), plant, no, dueBy: input.dueBy, date: input.date, mode: input.mode, reference, accountId: input.accountId,
      total, threshold, status: 'OPEN', parties, voucherIds: [], createdBy: role, createdAt: nowIso(),
    };
    if (run.accountId === undefined) delete run.accountId;
    for (const p of run.parties) {
      const v = createPayment({
        partyId: p.partyId, date: input.date, mode: input.mode, reference, accountId: input.accountId, amount: p.amount,
        adjustments: p.bills.map((b) => ({ type: b.type, id: b.id, amount: b.amount })), narration: `Payment run ${no}`, post: false,
      });
      p.voucherId = v.id;
      run.voucherIds.push(v.id);
    }
    if (total > threshold) {
      run.status = 'PENDING_APPROVAL';
      for (const id of run.voucherIds) db.vouchers[id].status = 'PENDING_APPROVAL';
      const ap = createApproval({
        type: PAYMENT_RUN, refType: PAYMENT_RUN_REF, refId: run.id, refNo: `${no} · ${parties.length} ${parties.length === 1 ? 'party' : 'parties'}`,
        title: 'Payment run', keyValue: total, keyValueKind: 'INR', payload: { runId: run.id, no, dueBy: run.dueBy, date: run.date, mode: run.mode, total, threshold, parties: structuredClone(run.parties) } satisfies PaymentRunApprovalPayload,
      });
      run.approval = { id: ap.id, status: 'PENDING' };
    }
    db.paymentRuns[run.id] = run;
    return db.paymentRuns[run.id];
  });
}

/** Snapshot shown in the inbox. */
export interface PaymentRunApprovalPayload extends Pick<PaymentRun, 'no' | 'dueBy' | 'date' | 'mode' | 'total' | 'threshold' | 'parties'> {
  runId: string;
}

/** Post every remaining Open voucher of the run, all or none. */
function postAll(runId: string): PaymentRun {
  return transact((db) => {
    const run = db.paymentRuns[runId];
    for (const id of run.voucherIds) {
      const v = db.vouchers[id];
      if (v && v.status === 'OPEN') postPayment(id);
    }
    run.status = 'POSTED';
    run.postedAt = nowIso();
    return db.paymentRuns[runId];
  });
}

function runOf(id: string): PaymentRun {
  const r = getDb().paymentRuns?.[id];
  if (!r || r.plant !== activePlant()) throw new NotFoundError(`Payment run ${id} not found`);
  return r;
}

/** Post an Open (under-threshold) run's vouchers. */
export function postPaymentRun(id: string): PaymentRun {
  requireRole(...ACCOUNTS_ROLES);
  const run = runOf(id);
  if (run.status !== 'OPEN') {
    throw new InvalidTransitionError(run.status === 'PENDING_APPROVAL'
      ? `${run.no} is waiting for the Plant Head's approval`
      : `${run.no} is already ${run.status.toLowerCase()}`);
  }
  return postAll(id);
}

/** PAYMENT_RUN approve: release the vouchers and post them all. Runs inside the approval transaction. */
export function onApprovePaymentRun(item: ApprovalItem): void {
  transact((db) => {
    const run = db.paymentRuns?.[item.refId];
    if (!run || run.status !== 'PENDING_APPROVAL') throw new InvalidTransitionError('This payment run is no longer waiting for approval');
    for (const id of run.voucherIds) if (db.vouchers[id]?.status === 'PENDING_APPROVAL') db.vouchers[id].status = 'OPEN';
    run.approval = { id: item.id, status: 'APPROVED' };
    postAll(run.id);
  });
}

/** PAYMENT_RUN reject: remove the drafts (none posted); the run keeps what it would have paid. */
export function onRejectPaymentRun(item: ApprovalItem, reason: string): void {
  transact((db) => {
    const run = db.paymentRuns?.[item.refId];
    if (!run || run.status !== 'PENDING_APPROVAL') return;
    for (const id of run.voucherIds) if (db.vouchers[id]?.status === 'PENDING_APPROVAL') delete db.vouchers[id];
    run.voucherIds = [];
    for (const p of run.parties) delete p.voucherId;
    run.status = 'REJECTED';
    run.approval = { id: item.id, status: 'REJECTED', reason };
  });
}

// ───────────── read ─────────────

export function listPaymentRuns(): PaymentRun[] {
  requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  return Object.values(getDb().paymentRuns ?? {})
    .filter((r) => r.plant === plant)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

export function getPaymentRun(id: string): { run: PaymentRun; vouchers: Voucher[] } {
  requireRole(...ACCOUNTS_ROLES);
  const run = runOf(id);
  const db = getDb();
  return { run, vouchers: run.voucherIds.map((v) => db.vouchers[v]).filter((v): v is Voucher => !!v) };
}

