/**
 * Direct expense voucher (ticket 02, Maharishi's Direct Expenses Entry). A DE voucher books a vendor bill
 * that isn't a stock purchase: saved Open (no postings), then posted through `postEntries`.
 * Postings are rebuilt from the voucher's expense details when it moves to Posted.
 */
import { AppError, InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber, financialYear } from '@/lib/docNumber';
import { stateName } from '@/lib/gstin';
import { istAt, nowIso } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { Party, PlantCode } from '@/types';
import { ACCOUNTS_ROLES, getAccount, getVoucher, partyAccountId, postEntries, stdAccountId } from './service';
import { computeExpense, expenseEntries } from './expense.logic';
import { needsApproval, submitForApproval } from './expense.approval.service';
import type { CostAllocationInput, DirectExpense, ExpenseInputType, ExpenseLineInput, ExpenseParty, Voucher } from './types';
import { buildCostAllocation } from './costCentre.service';

export class DuplicateBillError extends AppError {
  constructor(message: string, details?: unknown) {
    super('DUPLICATE_BILL', message, details);
  }
}

export const EXPENSE_INPUT_TYPES: { id: ExpenseInputType; label: string }[] = [
  { id: 'GST_INPUT', label: 'GST Input' },
  { id: 'NO_INPUT', label: 'No Input' },
  { id: 'INELIGIBLE', label: 'Ineligible' },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function clean<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

/** HSN/SAC and GST rate a new line starts with, from the Debit A/c (story 4). */
export function expenseLineDefaults(accountId: string): { hsnSac: string; gstRate: number } {
  const a = getAccount(accountId);
  return { hsnSac: a.hsnSac ?? '', gstRate: a.gstRate ?? 0 };
}

/** Bill From / Ship From as the voucher shows it: address, GSTIN, PAN (from the GSTIN) and state (story 9). */
export function expenseParty(p: Party): ExpenseParty {
  const addr = p.billingAddress;
  return clean({
    partyId: p.id,
    name: p.name,
    address: addr ? [addr.line1, addr.city, addr.pincode].filter(Boolean).join(', ') : p.town || undefined,
    gstin: p.gstin,
    pan: p.gstin ? p.gstin.slice(2, 12) : undefined,
    stateCode: p.stateCode,
  });
}

/** Party details for the Bill From picker, with the state name. */
export function billFromDetails(partyId: string): ExpenseParty & { stateName: string } {
  const p = plantParty(partyId, 'partyId');
  const x = expenseParty(p);
  return { ...x, stateName: stateName(x.stateCode) };
}

function plantParty(id: string, field: string): Party {
  const p = getDb().parties[id];
  if (!p || p.plant !== activePlant()) throw new ValidationError('Pick the party the bill is from', { field });
  return p;
}

export interface ExpenseInput {
  /** Doc Date, YYYY-MM-DD. */
  date: string;
  billNo: string;
  billDate: string;
  /** Bill From. */
  partyId: string;
  /** Ship From; defaults to Bill From. */
  shipFromPartyId?: string;
  /** Debit A/c (the expense). */
  debitAccountId: string;
  /** Credit A/c; defaults to the Bill From party. */
  creditAccountId?: string;
  inputType: ExpenseInputType;
  lines: ExpenseLineInput[];
  narration?: string;
  /** "Exps of Emp" / "Aprov by Emp" (ticket 03). */
  expsOfEmp?: string;
  aprovByEmp?: string;
  /** Cost Allocation of the taxable value (ticket 04). No lines = Unallocated. */
  costAllocation?: CostAllocationInput;
}

function activeAccount(id: string | undefined, field: string, label: string) {
  if (!id) throw new ValidationError(`${label} is required`, { field });
  let a;
  try {
    a = getAccount(id);
  } catch {
    throw new ValidationError(`${label} not found`, { field });
  }
  if (!a.active) throw new ValidationError(`${a.name} is inactive`, { field });
  return a;
}

/** Validate and compute the expense part of a voucher. Throws ValidationError / DuplicateBillError. */
function buildExpense(input: ExpenseInput, selfId?: string): DirectExpense {
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Doc Date is required', { field: 'date' });
  const billNo = input.billNo?.trim();
  if (!billNo) throw new ValidationError('Bill No is required', { field: 'billNo' });
  if (!input.billDate || !DATE_RE.test(input.billDate)) throw new ValidationError('Bill Date is required', { field: 'billDate' });
  const party = plantParty(input.partyId, 'partyId');
  const shipFrom = input.shipFromPartyId && input.shipFromPartyId !== party.id ? plantParty(input.shipFromPartyId, 'shipFromPartyId') : undefined;
  const debit = activeAccount(input.debitAccountId, 'debitAccountId', 'Debit A/c');
  if (debit.kind === 'PARTY') throw new ValidationError('Debit A/c must be an expense account, not a party', { field: 'debitAccountId' });
  const creditAccountId = input.creditAccountId || partyAccountId(party.id);
  const credit = activeAccount(creditAccountId, 'creditAccountId', 'Credit A/c');
  if (credit.id === debit.id) throw new ValidationError('Credit A/c must differ from Debit A/c', { field: 'creditAccountId' });
  if (!EXPENSE_INPUT_TYPES.some((t) => t.id === input.inputType)) throw new ValidationError('Pick the input type', { field: 'inputType' });
  if (!input.lines?.length) throw new ValidationError('Add at least one item line', { field: 'lines' });
  input.lines.forEach((l, i) => {
    const at = `Line ${i + 1}`;
    if (!l.item?.trim()) throw new ValidationError(`${at}: Item/Service is required`, { line: i, field: 'item' });
    if (!(l.billQty > 0)) throw new ValidationError(`${at}: Bill Qty must be more than 0`, { line: i, field: 'billQty' });
    if (!(l.rate > 0)) throw new ValidationError(`${at}: Rate must be more than 0`, { line: i, field: 'rate' });
    if (!(l.gstRate >= 0 && l.gstRate <= 28)) throw new ValidationError(`${at}: GST rate must be between 0 and 28%`, { line: i, field: 'gstRate' });
    for (const [k, v] of [['packPct', l.packPct], ['discPct', l.discPct]] as const) {
      if (v != null && !(v >= 0 && v <= 100)) throw new ValidationError(`${at}: ${k === 'packPct' ? 'Pack' : 'Disc'} % must be between 0 and 100`, { line: i, field: k });
    }
  });

  assertBillNotBooked(party.id, billNo, input.billDate, selfId);

  const plant = activePlant();
  const plantState = getDb().plants[plant]?.stateCode ?? '05';
  const lines = input.lines.map((l) => clean({ ...l, item: l.item.trim(), hsnSac: l.hsnSac?.trim() || undefined, unit: l.unit?.trim() || undefined }));
  const { lines: computed, totals } = computeExpense(lines, party.stateCode, plantState, input.inputType);
  return clean({
    billNo, billDate: input.billDate, billFrom: expenseParty(party), shipFrom: shipFrom ? expenseParty(shipFrom) : undefined,
    debitAccountId: debit.id, creditAccountId: credit.id, inputType: input.inputType, lines: computed.map(clean), totals,
    expsOfEmp: input.expsOfEmp?.trim() || undefined, aprovByEmp: input.aprovByEmp?.trim() || undefined,
  });
}

/** Story 19: the same party's Bill No may be booked once per financial year (cancelled vouchers excepted). */
function assertBillNotBooked(partyId: string, billNo: string, billDate: string, selfId?: string) {
  const plant = activePlant();
  const fy = financialYear(istAt(billDate, 12));
  const key = billNo.toLowerCase();
  const clash = Object.values(getDb().vouchers ?? {}).find((v) =>
    v.id !== selfId && v.plant === plant && v.type === 'DE' && v.status !== 'CANCELLED' && v.expense
    && v.expense.billFrom.partyId === partyId && v.expense.billNo.toLowerCase() === key
    && financialYear(istAt(v.expense.billDate, 12)) === fy);
  if (clash) {
    throw new DuplicateBillError(`Bill No ${billNo} from ${clash.expense!.billFrom.name} is already booked in FY ${fy} (${clash.no ?? 'Open voucher'})`,
      { field: 'billNo', voucherId: clash.id });
  }
}

function entriesFor(plant: PlantCode, x: DirectExpense, narration?: string) {
  return expenseEntries(x.lines, {
    debit: x.debitAccountId, credit: x.creditAccountId,
    cgstIn: stdAccountId(plant, 'CGST_IN'), sgstIn: stdAccountId(plant, 'SGST_IN'), igstIn: stdAccountId(plant, 'IGST_IN'),
    rcmPayable: stdAccountId(plant, 'RCM_PAYABLE'),
  }, narration ?? `Bill ${x.billNo} · ${x.billFrom.name}`);
}

/** Save a Direct expense as Open (story 20). With `id`, updates that Open voucher. No postings. */
export function saveExpense(input: ExpenseInput & { id?: string }): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  if (input.id) {
    const existing = getVoucher(input.id);
    if (existing.type !== 'DE') throw new ValidationError('Not a Direct expense voucher');
    if (existing.status !== 'OPEN') throw new InvalidTransitionError(`${existing.no ?? 'This voucher'} is ${existing.status.toLowerCase()} and can no longer be edited`);
  }
  const expense = buildExpense(input, input.id);
  const costAllocation = buildCostAllocation(input.costAllocation, expense.totals.taxable);
  const plant = activePlant();
  const narration = input.narration?.trim() || undefined;
  const lines = entriesFor(plant, expense, narration).map((e) => clean({ accountId: e.accountId, debit: e.debit ?? 0, credit: e.credit ?? 0 }));
  return transact((db) => {
    const id = input.id ?? newId('vch');
    const prev = db.vouchers[id];
    const v: Voucher = {
      id, plant, type: 'DE', date: input.date, status: 'OPEN', lines, narration, expense, costAllocation,
      createdBy: prev?.createdBy ?? role, createdAt: prev?.createdAt ?? nowIso(),
    };
    db.vouchers[id] = clean(v);
    return db.vouchers[id];
  });
}

/**
 * Post an Open Direct expense: rebuild its entries, give it a DE number and write balanced postings.
 * Above the plant's approval threshold it goes to Pending approval instead (ticket 03), unless `approved`
 * (the Expense voucher approval's own call, inside the approval transaction).
 */
export function postExpense(id: string, opts: { approved?: boolean } = {}): Voucher {
  requireRole(...ACCOUNTS_ROLES);
  const v = getVoucher(id);
  if (v.type !== 'DE' || !v.expense) throw new NotFoundError(`Direct expense ${id} not found`);
  if (v.status !== 'OPEN') throw new InvalidTransitionError(`${v.no ?? 'This voucher'} is already ${v.status.toLowerCase()}`);
  const x = v.expense;
  // Re-validate against today's masters and other vouchers (accounts may have been deactivated since saving).
  const expense = buildExpense({
    date: v.date, billNo: x.billNo, billDate: x.billDate, partyId: x.billFrom.partyId, shipFromPartyId: x.shipFrom?.partyId,
    debitAccountId: x.debitAccountId, creditAccountId: x.creditAccountId, inputType: x.inputType, lines: x.lines, narration: v.narration,
    expsOfEmp: x.expsOfEmp, aprovByEmp: x.aprovByEmp,
  }, v.id);
  const plant = v.plant;
  if (!opts.approved && needsApproval(plant, expense)) return submitForApproval(id, expense);
  const entries = entriesFor(plant, expense, v.narration);
  return transact((db) => {
    const no = docNumber.next(plant, 'DE', istAt(v.date, 12));
    const at = nowIso();
    postEntries({ plant, date: v.date, source: { type: 'DE', id, no }, entries });
    const cur = db.vouchers[id];
    cur.no = no;
    cur.status = 'POSTED';
    cur.postedAt = at;
    cur.expense = expense;
    cur.lines = entries.map((e) => clean({ accountId: e.accountId, debit: e.debit ?? 0, credit: e.credit ?? 0 }));
    return cur;
  });
}
