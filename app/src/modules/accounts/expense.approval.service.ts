/**
 * Expense voucher approval (ticket 03, spec stories 25–29). A Direct expense whose net amount is above the
 * plant's threshold goes to Pending approval instead of posting, and raises an "Expense voucher" approval
 * in the Plant Head's inbox. Approve posts it (see expense.approval.handlers.ts), reject returns it to Open.
 * "Is this voucher waiting?" is answered from the approvals, never from a copied field.
 */
import { InvalidTransitionError, ValidationError } from '@/lib/errors';
import { getDb, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { createApproval, pendingFor } from '@/modules/approvals/service';
import type { ApprovalItem, PlantCode, PlantSettings } from '@/types';
import { getAccount, getVoucher } from './service';
import { rateKey, ratesOf } from './expense.approval.logic';
import type { DirectExpense, ExpenseLine, ExpenseTotals, Voucher } from './types';

export const EXPENSE_VOUCHER = 'EXPENSE_VOUCHER';
/** Approvals of DE vouchers carry this refType; refId is the voucher id. */
export const EXPENSE_REF_TYPE = 'VOUCHER';
export const DEFAULT_EXPENSE_APPROVAL_THRESHOLD = 25000;

/** The plant's threshold (₹). Old persisted settings lack the field, so it falls back to the default. */
export function expenseApprovalThreshold(plant: PlantCode = activePlant()): number {
  return getDb().settings[plant]?.expenseApprovalThreshold ?? DEFAULT_EXPENSE_APPROVAL_THRESHOLD;
}

/** Change the plant's threshold. Plant Head only. */
export function setExpenseApprovalThreshold(amount: number): PlantSettings {
  requireRole('PH');
  if (!Number.isFinite(amount) || amount < 0) throw new ValidationError('Threshold must be 0 or more', { field: 'expenseApprovalThreshold' });
  const plant = activePlant();
  return transact((db) => {
    db.settings[plant] = { ...db.settings[plant]!, expenseApprovalThreshold: Math.round(amount * 100) / 100 };
    return db.settings[plant]!;
  });
}

/** Above (not at) the threshold needs the Plant Head. */
export const needsApproval = (plant: PlantCode, x: DirectExpense): boolean => x.totals.net > expenseApprovalThreshold(plant);

/** What the inbox shows: a snapshot of the voucher when it was sent. */
export interface ExpenseApprovalPayload {
  voucherId: string;
  date: string;
  billNo: string;
  billDate: string;
  billFrom: string;
  billFromGstin?: string;
  debitAccount: string;
  expsOfEmp?: string;
  aprovByEmp?: string;
  inputType: DirectExpense['inputType'];
  partyStateCode: string;
  plantStateCode: string;
  lines: ExpenseLine[];
  totals: ExpenseTotals;
  threshold: number;
  narration?: string;
}

/** Move a validated expense to Pending approval and raise its approval. Joins the caller's transaction. */
export function submitForApproval(id: string, expense: DirectExpense): Voucher {
  return transact((db) => {
    const cur = db.vouchers[id];
    const plant = cur.plant;
    cur.status = 'PENDING_APPROVAL';
    cur.expense = expense;
    const payload: ExpenseApprovalPayload = {
      voucherId: id, date: cur.date, billNo: expense.billNo, billDate: expense.billDate, billFrom: expense.billFrom.name,
      billFromGstin: expense.billFrom.gstin, debitAccount: getAccount(expense.debitAccountId).name,
      expsOfEmp: expense.expsOfEmp, aprovByEmp: expense.aprovByEmp, inputType: expense.inputType,
      partyStateCode: expense.billFrom.stateCode, plantStateCode: db.plants[plant]?.stateCode ?? '05',
      lines: expense.lines, totals: expense.totals, threshold: expenseApprovalThreshold(plant), narration: cur.narration,
    };
    for (const k of Object.keys(payload) as (keyof ExpenseApprovalPayload)[]) if (payload[k] === undefined) delete payload[k];
    createApproval({
      type: EXPENSE_VOUCHER, refType: EXPENSE_REF_TYPE, refId: id, refNo: `Bill ${expense.billNo} · ${expense.billFrom.name}`,
      keyValue: expense.totals.net, keyValueKind: 'INR', payload, originalValues: ratesOf(expense.lines),
    });
    return cur;
  });
}

/** Approve with "Modify": put the Plant Head's rates on the voucher and return it to Open so it can post. In the approval transaction. */
export function applyApprovedRates(voucherId: string, finalValues: unknown): void {
  transact((db) => {
    const cur = db.vouchers[voucherId];
    if (!cur?.expense || cur.status !== 'PENDING_APPROVAL') throw new InvalidTransitionError('This voucher is no longer waiting for approval');
    const rates = (finalValues ?? {}) as Record<string, unknown>;
    cur.expense.lines.forEach((l, i) => {
      const r = rates[rateKey(i)];
      if (r === undefined) return;
      if (typeof r !== 'number' || !(r > 0)) throw new ValidationError(`${rateKey(i)} must be more than 0`);
      l.rate = r;
    });
    cur.status = 'OPEN';
  });
}

/** Reject: the voucher goes back to Open with no postings; the reason stays on the approval. */
export function onRejectExpense(item: ApprovalItem): void {
  transact((db) => {
    const cur = db.vouchers[item.refId];
    if (cur && cur.status === 'PENDING_APPROVAL') cur.status = 'OPEN';
  });
}

/** The latest approval of a DE voucher (pending, approved or rejected), or undefined. */
export function expenseApprovalOf(voucherId: string): ApprovalItem | undefined {
  getVoucher(voucherId); // plant check
  return Object.values(getDb().approvals)
    .filter((a) => a.type === EXPENSE_VOUCHER && a.refType === EXPENSE_REF_TYPE && a.refId === voucherId)
    .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt) || b.id.localeCompare(a.id))[0];
}

/** One row of "List of Pending Approval". */
export interface PendingExpenseRow {
  voucherId: string;
  approvalId?: string;
  date: string;
  billNo: string;
  billFrom: string;
  net: number;
  expsOfEmp?: string;
  aprovByEmp?: string;
  sentAt?: string;
}

/** "List of Pending Approval" (story 28): this plant's DE vouchers waiting for the Plant Head, oldest first. */
export function pendingExpenses(): PendingExpenseRow[] {
  const plant = activePlant();
  return Object.values(getDb().vouchers ?? {})
    .filter((v) => v.plant === plant && v.type === 'DE' && v.status === 'PENDING_APPROVAL' && v.expense)
    .map((v) => {
      const ap = pendingFor(EXPENSE_REF_TYPE, v.id);
      const x = v.expense!;
      const row: PendingExpenseRow = {
        voucherId: v.id, approvalId: ap?.id, date: v.date, billNo: x.billNo, billFrom: x.billFrom.name, net: x.totals.net,
        expsOfEmp: x.expsOfEmp, aprovByEmp: x.aprovByEmp, sentAt: ap?.raisedAt,
      };
      for (const k of Object.keys(row) as (keyof PendingExpenseRow)[]) if (row[k] === undefined) delete row[k];
      return row;
    })
    .sort((a, b) => (a.sentAt ?? '').localeCompare(b.sentAt ?? '') || a.voucherId.localeCompare(b.voucherId));
}
