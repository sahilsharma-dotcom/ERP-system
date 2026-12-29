/**
 * Accounts module (spec: Maharishi parity). Owns the Account master, Vouchers and Postings.
 * Screens and other modules reach it only through `api.accounts`; auto-posting listeners live in this module.
 *
 * Central operation: `postEntries` — post a balanced set of entries for a source document.
 * Every voucher type and every automatic posting goes through it.
 */
import { NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber, financialYear } from '@/lib/docNumber';
import { istAt, nowIso } from '@/lib/time';
import { formatINR } from '@/lib/format';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { Party, PlantCode, RoleCode } from '@/types';
import type { Account, AccountHead, AccountView, Posting, SourceRef, Voucher, VoucherLine } from './types';
import { paise } from '@/lib/money';
import { clean } from '@/lib/utils';

export const ACCOUNT_HEADS: { id: AccountHead; label: string }[] = [
  { id: 'EXPENSES', label: 'Expenses' },
  { id: 'INCOME', label: 'Income' },
  { id: 'ASSETS', label: 'Assets' },
  { id: 'LIABILITIES', label: 'Liabilities' },
  { id: 'BANK_CASH', label: 'Bank & Cash' },
  { id: 'DUTIES_TAXES', label: 'Duties & Taxes' },
  { id: 'SUNDRY_DEBTORS', label: 'Sundry Debtors' },
  { id: 'SUNDRY_CREDITORS', label: 'Sundry Creditors' },
];
export const headLabel = (h: AccountHead): string => ACCOUNT_HEADS.find((x) => x.id === h)?.label ?? h;

/** Roles that may write to Accounts. */
export const ACCOUNTS_ROLES: RoleCode[] = ['AC', 'PH'];

/** Seeded standard accounts per plant. Auto-postings (tickets 06/07) address them via `stdAccountId`. */
export const STANDARD_ACCOUNTS = {
  CASH: { name: 'Cash', head: 'BANK_CASH' },
  BANK: { name: 'Bank', head: 'BANK_CASH' },
  CGST_IN: { name: 'CGST Input', head: 'DUTIES_TAXES' },
  SGST_IN: { name: 'SGST Input', head: 'DUTIES_TAXES' },
  IGST_IN: { name: 'IGST Input', head: 'DUTIES_TAXES' },
  CGST_OUT: { name: 'CGST Output', head: 'DUTIES_TAXES' },
  SGST_OUT: { name: 'SGST Output', head: 'DUTIES_TAXES' },
  IGST_OUT: { name: 'IGST Output', head: 'DUTIES_TAXES' },
  RCM_PAYABLE: { name: 'RCM Payable', head: 'DUTIES_TAXES' },
  PURCHASES: { name: 'Purchases', head: 'EXPENSES' },
  SALES: { name: 'Sales', head: 'INCOME' },
  SCRAP_SALES: { name: 'Scrap Sales', head: 'INCOME' },
  /** Invoice round-off to the rupee (ticket 07). */
  ROUND_OFF: { name: 'Round Off', head: 'EXPENSES' },
} as const satisfies Record<string, { name: string; head: AccountHead }>;
export type StandardAccount = keyof typeof STANDARD_ACCOUNTS;

export const stdAccountId = (plant: PlantCode, code: StandardAccount): string => `${plant}-${code}`;

const PARTY_PREFIX = 'party:';
/** Virtual account id for a Party. */
export const partyAccountId = (partyId: string): string => `${PARTY_PREFIX}${partyId}`;

/** Customers and scrap buyers owe us (Sundry Debtors); everyone else is a creditor. */
const partyHead = (p: Party): AccountHead =>
  p.kind === 'CUSTOMER' || p.kind === 'SCRAP_BUYER' || (p.type === 'customer' && p.kind !== 'SERVICE') ? 'SUNDRY_DEBTORS' : 'SUNDRY_CREDITORS';

const fromLedger = (a: Account): AccountView => ({
  id: a.id, name: a.name, head: a.head, active: a.active, kind: 'LEDGER', system: a.system, hsnSac: a.hsnSac, gstRate: a.gstRate,
});
const fromParty = (p: Party): AccountView => ({ id: partyAccountId(p.id), name: p.name, head: partyHead(p), active: true, kind: 'PARTY', partyId: p.id });

/** All accounts of a plant, stored and virtual. */
function allAccounts(plant: PlantCode): AccountView[] {
  const db = getDb();
  return [
    ...Object.values(db.accounts).filter((a) => a.plant === plant).map(fromLedger),
    ...Object.values(db.parties).filter((p) => p.plant === plant).map(fromParty),
  ];
}

/** Resolve an account id within a plant, or undefined. */
function findAccount(id: string, plant: PlantCode): AccountView | undefined {
  const db = getDb();
  if (id.startsWith(PARTY_PREFIX)) {
    const p = db.parties[id.slice(PARTY_PREFIX.length)];
    return p && p.plant === plant ? fromParty(p) : undefined;
  }
  const a = db.accounts[id];
  return a && a.plant === plant ? fromLedger(a) : undefined;
}

// ───────────────────────────── Account master ─────────────────────────────

export interface AccountFilter {
  q?: string;
  head?: AccountHead | AccountHead[];
  includeInactive?: boolean;
}

/** Chart of accounts for the active plant, sorted by head order then name. `q` matches name or head label. */
export function listAccounts(f: AccountFilter = {}): AccountView[] {
  const heads = f.head ? ([] as AccountHead[]).concat(f.head) : undefined;
  const q = f.q?.trim().toLowerCase();
  const order = (h: AccountHead) => ACCOUNT_HEADS.findIndex((x) => x.id === h);
  return allAccounts(activePlant())
    .filter((a) => f.includeInactive || a.active)
    .filter((a) => !heads || heads.includes(a.head))
    .filter((a) => !q || `${a.name} ${headLabel(a.head)}`.toLowerCase().includes(q))
    .sort((a, b) => order(a.head) - order(b.head) || a.name.localeCompare(b.name));
}

export function getAccount(id: string): AccountView {
  const a = findAccount(id, activePlant());
  if (!a) throw new NotFoundError(`Account ${id} not found`);
  return a;
}

export interface AccountInput {
  name: string;
  head: AccountHead;
  hsnSac?: string;
  gstRate?: number;
}

/** Add a ledger account. Party heads are refused: parties appear automatically. */
export function createAccount(input: AccountInput): AccountView {
  requireRole(...ACCOUNTS_ROLES);
  const name = input.name?.trim();
  if (!name) throw new ValidationError('Account name is required', { field: 'name' });
  if (!ACCOUNT_HEADS.some((h) => h.id === input.head)) throw new ValidationError('Pick an account head', { field: 'head' });
  if (input.head === 'SUNDRY_DEBTORS' || input.head === 'SUNDRY_CREDITORS') {
    throw new ValidationError('Parties appear under Sundry Debtors / Creditors automatically; add them as a Party', { field: 'head' });
  }
  if (input.gstRate != null && (input.gstRate < 0 || input.gstRate > 28)) throw new ValidationError('GST rate must be between 0 and 28%', { field: 'gstRate' });
  const plant = activePlant();
  if (allAccounts(plant).some((a) => a.name.toLowerCase() === name.toLowerCase())) {
    throw new ValidationError(`An account named "${name}" already exists`, { field: 'name' });
  }
  return transact((db) => {
    const acc: Account = { id: newId('acc'), plant, name, head: input.head, active: true, hsnSac: input.hsnSac?.trim() || undefined, gstRate: input.gstRate, createdAt: nowIso() };
    db.accounts[acc.id] = clean(acc);
    return fromLedger(acc);
  });
}

/** Deactivate a ledger account: its history stays, it is no longer pickable on vouchers. */
export function deactivateAccount(id: string): AccountView {
  requireRole(...ACCOUNTS_ROLES);
  const a = getAccount(id);
  if (a.kind === 'PARTY') throw new ValidationError('Party accounts follow the Party master');
  if (a.system) throw new ValidationError(`${a.name} is a standard account and cannot be deactivated`);
  return transact((db) => {
    db.accounts[id].active = false;
    return fromLedger(db.accounts[id]);
  });
}

// ───────────────────────────── Posting (the central operation) ─────────────────────────────

const rupees = (p: number) => p / 100;

export interface EntryInput {
  accountId: string;
  debit?: number;
  credit?: number;
  narration?: string;
  /** A reversing entry: the posting it reverses (written onto the posting, which is never edited afterwards). */
  reverses?: string;
}

export interface PostEntriesInput {
  /** Defaults to the active plant. Seeds pass it explicitly. */
  plant?: PlantCode;
  /** YYYY-MM-DD (IST). */
  date: string;
  source: SourceRef;
  entries: EntryInput[];
}

/** Validate a set of entries and return them normalised (2 dp, debit/credit both set). Throws ValidationError. */
export function validateEntries(plant: PlantCode, entries: EntryInput[], opts: { requireActive?: boolean } = {}): VoucherLine[] {
  if (entries.length < 2) throw new ValidationError('A voucher needs at least one debit and one credit line');
  const lines = entries.map((e, i) => {
    const debit = paise(e.debit ?? 0);
    const credit = paise(e.credit ?? 0);
    if (debit < 0 || credit < 0) throw new ValidationError(`Line ${i + 1}: amounts cannot be negative`, { line: i });
    if ((debit > 0) === (credit > 0)) throw new ValidationError(`Line ${i + 1}: enter either a debit or a credit`, { line: i });
    const acc = findAccount(e.accountId, plant);
    if (!acc) throw new ValidationError(`Line ${i + 1}: account not found`, { line: i });
    if (opts.requireActive && !acc.active) throw new ValidationError(`Line ${i + 1}: ${acc.name} is inactive`, { line: i });
    return clean({ accountId: e.accountId, debit: rupees(debit), credit: rupees(credit), narration: e.narration?.trim() || undefined });
  });
  const dr = lines.reduce((s, l) => s + paise(l.debit), 0);
  const cr = lines.reduce((s, l) => s + paise(l.credit), 0);
  if (!lines.some((l) => l.debit > 0) || !lines.some((l) => l.credit > 0)) throw new ValidationError('A voucher needs at least one debit and one credit line');
  if (dr !== cr) throw new ValidationError(`Debits (${formatINR(rupees(dr))}) must equal credits (${formatINR(rupees(cr))})`, { debit: rupees(dr), credit: rupees(cr) });
  return lines;
}

/**
 * Post a balanced set of entries for a source document. Enforces debit = credit and stamps plant,
 * financial year and source reference. Joins the caller's transaction (use inside event handlers).
 */
export function postEntries(input: PostEntriesInput): Posting[] {
  const plant = input.plant ?? activePlant();
  const lines = validateEntries(plant, input.entries);
  const fy = financialYear(istAt(input.date, 12));
  return transact((db) =>
    lines.map((l, i) => {
      const seq = (db.counters['seq:posting'] ?? 0) + 1;
      db.counters['seq:posting'] = seq;
      const p: Posting = {
        id: `pst_${seq}`, plant, fy, date: input.date, accountId: l.accountId, debit: l.debit, credit: l.credit, narration: l.narration,
        source: { ...input.source }, seq, reverses: input.entries[i].reverses,
      };
      db.postings[p.id] = clean(p);
      return p;
    }),
  );
}

/** Every posting of a source document (originals and reversals), in the order written. */
export function postingsOf(source: Pick<SourceRef, 'type' | 'id'>): Posting[] {
  return Object.values(getDb().postings ?? {})
    .filter((p) => p.source.type === source.type && p.source.id === source.id)
    .sort((a, b) => a.seq - b.seq);
}

/** True once a posting set exists for this source document. */
export const hasPostings = (source: Pick<SourceRef, 'type' | 'id'>): boolean => postingsOf(source).length > 0;

/**
 * Write a reversing posting (debit and credit swapped, `reverses` set) for each posting of the source not reversed yet,
 * under the same source, so its statement keeps both and nets to zero. Idempotent: nothing left to reverse writes nothing.
 * Joins the caller's transaction.
 */
export function reversePostings(source: SourceRef, opts: { date: string; narration: string }): Posting[] {
  const all = postingsOf(source);
  const reversed = new Set(all.map((p) => p.reverses).filter((x): x is string => !!x));
  const open = all.filter((p) => !p.reverses && !reversed.has(p.id));
  if (!open.length) return [];
  return postEntries({
    plant: open[0].plant, date: opts.date, source,
    entries: open.map((p) => ({ accountId: p.accountId, debit: p.credit, credit: p.debit, narration: opts.narration, reverses: p.id })),
  });
}

/**
 * Post a stored voucher: give it its number (unless it has one), mark it Posted and write its posting set
 * (its lines unless `entries` are given). Joins the caller's transaction.
 */
export function postVoucher(id: string, opts: { entries?: EntryInput[]; at?: string } = {}): Voucher {
  return transact((db) => {
    const v = db.vouchers[id];
    v.no ??= docNumber.next(v.plant, v.type, istAt(v.date, 12));
    v.status = 'POSTED';
    v.postedAt = opts.at ?? nowIso();
    postEntries({ plant: v.plant, date: v.date, source: { type: v.type, id, no: v.no }, entries: opts.entries ?? v.lines });
    return v;
  });
}

// ───────────────────────────── Vouchers ─────────────────────────────

export interface JournalInput {
  date: string;
  narration?: string;
  lines: EntryInput[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Create and post a Journal voucher. Refused unless debits equal credits. */
export function createJournal(input: JournalInput): Voucher {
  const role = requireRole(...ACCOUNTS_ROLES);
  if (!input.date || !DATE_RE.test(input.date)) throw new ValidationError('Voucher date is required', { field: 'date' });
  const plant = activePlant();
  const lines = validateEntries(plant, input.lines, { requireActive: true });
  return transact((db) => {
    const id = newId('vch');
    const at = nowIso();
    const v: Voucher = { id, plant, type: 'JV', date: input.date, status: 'OPEN', lines, narration: input.narration?.trim() || undefined, createdBy: role, createdAt: at };
    db.vouchers[id] = clean(v);
    return postVoucher(id, { at, entries: lines.map((l) => ({ ...l, narration: l.narration ?? v.narration })) });
  });
}

export function getVoucher(id: string): Voucher {
  const v = getDb().vouchers[id];
  if (!v || v.plant !== activePlant()) throw new NotFoundError(`Voucher ${id} not found`);
  return v;
}

export interface VoucherFilter {
  type?: Voucher['type'];
  status?: Voucher['status'];
}

/** Vouchers of the active plant, newest first. */
export function listVouchers(f: VoucherFilter = {}): Voucher[] {
  const plant = activePlant();
  return Object.values(getDb().vouchers)
    .filter((v) => v.plant === plant && (!f.type || v.type === f.type) && (!f.status || v.status === f.status))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

// ───────────────────────────── Statement ─────────────────────────────

/** Where a statement line links to, per source type. Later tickets append (PB, SIV, INV, SINV...). */
export const SOURCE_LINKS: Record<string, (id: string) => string> = {
  JV: (id) => `/accounts/vouchers/${id}`,
  DE: (id) => `/accounts/vouchers/${id}`,
  PV: (id) => `/accounts/vouchers/${id}`,
  RV: (id) => `/accounts/vouchers/${id}`,
  DBN: (id) => `/accounts/vouchers/${id}`,
  CRN: (id) => `/accounts/vouchers/${id}`,
};

export interface StatementRow {
  postingId: string;
  date: string;
  sourceType: string;
  sourceId: string;
  voucherNo?: string;
  href?: string;
  narration?: string;
  debit: number;
  credit: number;
  /** Running balance, debit positive. */
  balance: number;
}

export interface Statement {
  account: AccountView;
  from?: string;
  to?: string;
  /** Balances are debit-positive: > 0 is Dr, < 0 is Cr. */
  opening: number;
  rows: StatementRow[];
  totalDebit: number;
  totalCredit: number;
  closing: number;
}

export interface StatementQuery {
  accountId: string;
  /** Inclusive, YYYY-MM-DD. */
  from?: string;
  to?: string;
}

/** Account statement computed from postings (nothing stored). */
export function accountStatement(q: StatementQuery): Statement {
  const plant = activePlant();
  const account = getAccount(q.accountId);
  const ps = Object.values(getDb().postings)
    .filter((p) => p.plant === plant && p.accountId === account.id && (!q.to || p.date <= q.to))
    .sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
  let bal = 0;
  let dr = 0;
  let cr = 0;
  let opening = 0;
  const rows: StatementRow[] = [];
  for (const p of ps) {
    bal += paise(p.debit) - paise(p.credit);
    if (q.from && p.date < q.from) {
      opening = bal;
      continue;
    }
    dr += paise(p.debit);
    cr += paise(p.credit);
    rows.push({
      postingId: p.id, date: p.date, sourceType: p.source.type, sourceId: p.source.id, voucherNo: p.source.no,
      href: SOURCE_LINKS[p.source.type]?.(p.source.id), narration: p.narration, debit: p.debit, credit: p.credit, balance: rupees(bal),
    });
  }
  return { account, from: q.from, to: q.to, opening: rupees(opening), rows, totalDebit: rupees(dr), totalCredit: rupees(cr), closing: rupees(bal) };
}
