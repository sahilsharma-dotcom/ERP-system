/**
 * Recurring vouchers (ticket 18, story 76). An Accountant sets one up from an existing Direct expense;
 * the `accounts.recurring` automation rule drafts it as an Open DE voucher on each due date (catching up
 * missed periods once each) and notifies the Accountant, who enters the Bill No and posts it.
 */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { PlantCode } from '@/types';
import { ACCOUNTS_ROLES, getAccount, getVoucher, stdAccountId } from './service';
import { expenseParty } from './expense.service';
import { computeExpense, expenseEntries } from './expense.logic';
import { firstPeriodFrom } from './recurring.logic';
import type { RecurringFrequency, RecurringVoucher } from './recurring.types';
import type { ExpenseLineInput, Voucher } from './types';

export const RECURRING_FREQUENCIES: { id: RecurringFrequency; label: string }[] = [
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'QUARTERLY', label: 'Quarterly' },
];

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Extra voucher details a draft copies from its source as they are (ticket 04's cost allocation). */
const CARRY_KEY = /alloc|costCentre/i;

function clean<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

const all = (): RecurringVoucher[] => Object.values(getDb().recurringVouchers ?? {});

export function listRecurring(plant: PlantCode = activePlant()): RecurringVoucher[] {
  return all().filter((r) => r.plant === plant).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export function getRecurring(id: string): RecurringVoucher {
  const r = getDb().recurringVouchers?.[id];
  if (!r || r.plant !== activePlant()) throw new NotFoundError(`Recurring voucher ${id} not found`);
  return r;
}

/** The definition (and period) a voucher was drafted from, if any. */
export function recurringFor(voucherId: string): { definition: RecurringVoucher; period: string } | null {
  for (const r of listRecurring()) {
    const period = Object.keys(r.drafts).find((p) => r.drafts[p] === voucherId);
    if (period) return { definition: r, period };
  }
  return null;
}

export interface RecurringInput {
  /** The Direct expense to copy party, accounts, lines and allocation from. */
  fromVoucherId: string;
  name: string;
  frequency: RecurringFrequency;
  /** Day of month, 1–31. */
  day: number;
  /** First period, YYYY-MM. Defaults to the first one due from today. */
  startMonth?: string;
}

const pickCarry = (o: object | undefined) => {
  const out = Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => CARRY_KEY.test(k) && v !== undefined));
  return Object.keys(out).length ? out : undefined;
};

const lineInput = (l: ExpenseLineInput): ExpenseLineInput => clean({
  item: l.item, hsnSac: l.hsnSac, unit: l.unit, nos: l.nos, recQty: l.recQty, billQty: l.billQty, rate: l.rate,
  packPct: l.packPct, discPct: l.discPct, gstRate: l.gstRate, rcm: l.rcm, input: l.input,
});

export function createRecurring(input: RecurringInput): RecurringVoucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  const src = getVoucher(input.fromVoucherId);
  const x = src.expense;
  if (src.type !== 'DE' || !x) throw new ValidationError('Recurring vouchers are set up from a Direct expense', { field: 'fromVoucherId' });
  const name = input.name?.trim();
  if (!name) throw new ValidationError('Name is required', { field: 'name' });
  if (!RECURRING_FREQUENCIES.some((f) => f.id === input.frequency)) throw new ValidationError('Pick monthly or quarterly', { field: 'frequency' });
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > 31) throw new ValidationError('Day of month must be between 1 and 31', { field: 'day' });
  if (input.startMonth && !MONTH_RE.test(input.startMonth)) throw new ValidationError('Start month must be YYYY-MM', { field: 'startMonth' });
  const carry = clean({ voucher: pickCarry(src), expense: pickCarry(x) });
  return transact((db) => {
    db.recurringVouchers ??= {};
    const r: RecurringVoucher = clean({
      id: newId('rcv'), plant: src.plant, name, frequency: input.frequency, day: input.day,
      startMonth: input.startMonth ?? firstPeriodFrom(today(), input.day), status: 'ACTIVE' as const,
      sourceVoucherId: src.id, partyId: x.billFrom.partyId, shipFromPartyId: x.shipFrom?.partyId,
      debitAccountId: x.debitAccountId, creditAccountId: x.creditAccountId, inputType: x.inputType,
      lines: x.lines.map(lineInput), narration: src.narration,
      carry: Object.keys(carry).length ? carry : undefined,
      drafts: {}, createdBy: role, createdAt: nowIso(),
    });
    db.recurringVouchers[r.id] = r;
    return r;
  });
}

function setStatus(id: string, to: RecurringVoucher['status']): RecurringVoucher {
  requireRole(...ACCOUNTS_ROLES);
  const r = getRecurring(id);
  if (r.status === 'ENDED') throw new InvalidTransitionError(`${r.name} has ended`);
  if (r.status === to) return r;
  return transact((db) => {
    const cur = db.recurringVouchers[id];
    cur.status = to;
    if (to === 'ACTIVE') cur.activeFrom = today(); // periods due while paused are skipped
    if (to === 'ENDED') cur.endedOn = today();
    return cur;
  });
}

/** Stop drafting until resumed. Periods that fall due while paused are skipped. */
export const pauseRecurring = (id: string) => setStatus(id, 'PAUSED');
export const resumeRecurring = (id: string) => setStatus(id, 'ACTIVE');
/** Stop for good. */
export const endRecurring = (id: string) => setStatus(id, 'ENDED');

/**
 * Draft the Open DE voucher for one period (called by the automation rule, inside its firing).
 * Bill No is left blank for the Accountant; Doc Date and Bill Date are the due date.
 */
export function draftRecurring(id: string, period: string, due: string, voucherId: string = newId('vch')): Voucher {
  const r = getDb().recurringVouchers[id];
  if (!r) throw new NotFoundError(`Recurring voucher ${id} not found`);
  if (r.drafts[period]) throw new InvalidTransitionError(`${r.name} is already drafted for ${period}`);
  const db = getDb();
  const party = db.parties[r.partyId];
  if (!party) throw new ValidationError(`${r.name}: party not found`);
  const ship = r.shipFromPartyId ? db.parties[r.shipFromPartyId] : undefined;
  for (const accId of [r.debitAccountId, r.creditAccountId]) {
    const a = getAccount(accId);
    if (!a.active) throw new ValidationError(`${r.name}: ${a.name} is inactive`);
  }
  const plantState = db.plants[r.plant]?.stateCode ?? '05';
  const { lines, totals } = computeExpense(r.lines, party.stateCode, plantState, r.inputType);
  const entries = expenseEntries(lines, {
    debit: r.debitAccountId, credit: r.creditAccountId,
    cgstIn: stdAccountId(r.plant, 'CGST_IN'), sgstIn: stdAccountId(r.plant, 'SGST_IN'), igstIn: stdAccountId(r.plant, 'IGST_IN'),
    rcmPayable: stdAccountId(r.plant, 'RCM_PAYABLE'),
  }, r.narration ?? `${r.name} · ${party.name}`);
  return transact((d) => {
    const v: Voucher = clean({
      ...r.carry?.voucher,
      id: voucherId, plant: r.plant, type: 'DE' as const, date: due, status: 'OPEN' as const, narration: r.narration,
      lines: entries.map((e) => clean({ accountId: e.accountId, debit: e.debit ?? 0, credit: e.credit ?? 0 })),
      expense: clean({
        ...r.carry?.expense,
        billNo: '', billDate: due, billFrom: expenseParty(party), shipFrom: ship ? expenseParty(ship) : undefined,
        debitAccountId: r.debitAccountId, creditAccountId: r.creditAccountId, inputType: r.inputType, lines: lines.map(clean), totals,
      }),
      createdBy: 'AC' as const, createdAt: nowIso(),
    });
    d.vouchers[v.id] = v;
    d.recurringVouchers[id].drafts[period] = v.id;
    return v;
  });
}
