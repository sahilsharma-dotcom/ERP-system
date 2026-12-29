/**
 * Party balances for the Plant Head's Accounts card (ticket 10, story 49): the largest creditor balances
 * (what we owe) and debtor balances (what we are owed), computed from postings like every statement.
 */
import { getDb } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import type { PlantCode } from '@/types';
import { ACCOUNTS_ROLES, listAccounts } from './service';

export interface PartyBalanceRow {
  accountId: string;
  partyId: string;
  name: string;
  /** Positive: Cr for a creditor, Dr for a debtor. */
  balance: number;
  /** The party's Account statement. */
  href: string;
}

export interface PartyBalances {
  creditors: PartyBalanceRow[];
  debtors: PartyBalanceRow[];
}

/** Top `limit` (default 10) creditor and debtor balances of the active plant, largest first. Settled parties are left out. */
export function partyBalances(opts: { limit?: number } = {}): PartyBalances {
  requireRole(...ACCOUNTS_ROLES);
  const limit = opts.limit ?? 10;
  const plant = activePlant();
  const net = new Map<string, number>();
  for (const p of Object.values(getDb().postings ?? {})) {
    if (p.plant !== plant || !p.accountId.startsWith('party:')) continue;
    net.set(p.accountId, (net.get(p.accountId) ?? 0) + Math.round(p.debit * 100) - Math.round(p.credit * 100));
  }
  const parties = listAccounts({ head: ['SUNDRY_CREDITORS', 'SUNDRY_DEBTORS'], includeInactive: true });
  const rows = (head: 'SUNDRY_CREDITORS' | 'SUNDRY_DEBTORS', sign: 1 | -1): PartyBalanceRow[] =>
    parties
      .filter((a) => a.head === head)
      .map((a) => ({ accountId: a.id, partyId: a.partyId!, name: a.name, balance: (sign * (net.get(a.id) ?? 0)) / 100, href: `/accounts/statement/${encodeURIComponent(a.id)}` }))
      .filter((r) => r.balance > 0)
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name))
      .slice(0, limit);
  return { creditors: rows('SUNDRY_CREDITORS', -1), debtors: rows('SUNDRY_DEBTORS', 1) };
}

export interface TrialBalance {
  plant: PlantCode;
  /** Sum of every posting's debit and credit at the plant (they must be equal). */
  debit: number;
  credit: number;
  /** Number of postings. */
  entries: number;
}

/** Trial balance totals of a plant (default: the active one), computed from postings like every statement. */
export function trialBalance(plant: PlantCode = activePlant()): TrialBalance {
  let dr = 0;
  let cr = 0;
  let entries = 0;
  for (const p of Object.values(getDb().postings ?? {})) {
    if (p.plant !== plant) continue;
    dr += Math.round(p.debit * 100);
    cr += Math.round(p.credit * 100);
    entries += 1;
  }
  return { plant, debit: dr / 100, credit: cr / 100, entries };
}
