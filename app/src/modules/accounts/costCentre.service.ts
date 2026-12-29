/**
 * Cost centres and cost allocation (ticket 04, stories 7 and 30–32). Cost centres are per-plant master data
 * (they survive Fresh start). A Direct expense may split its taxable value across them by amount or %;
 * the cost-centre summary totals posted vouchers per centre, with "Unallocated" for vouchers without a split.
 */
import { NotFoundError, ValidationError } from '@/lib/errors';
import { nowIso } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { ACCOUNTS_ROLES } from './service';
import { checkAllocation, toAllocation } from './costCentre.logic';
import type { CostAllocation, CostAllocationInput, CostCentre } from './types';

/** Cost centres of the active plant in the order they were added. Active only unless `includeInactive`. */
export function listCostCentres(f: { includeInactive?: boolean } = {}): CostCentre[] {
  const plant = activePlant();
  return Object.values(getDb().costCentres ?? {}).filter((c) => c.plant === plant && (f.includeInactive || c.active));
}

function plantCostCentre(id: string): CostCentre {
  const c = getDb().costCentres?.[id];
  if (!c || c.plant !== activePlant()) throw new NotFoundError(`Cost centre ${id} not found`);
  return c;
}

export function createCostCentre(input: { name: string }): CostCentre {
  requireRole(...ACCOUNTS_ROLES);
  const name = input.name?.trim().replace(/\s+/g, ' ');
  if (!name) throw new ValidationError('Cost centre name is required', { field: 'name' });
  const key = name.toLowerCase();
  if (listCostCentres({ includeInactive: true }).some((c) => c.name.toLowerCase() === key)) {
    throw new ValidationError(`${name} already exists`, { field: 'name' });
  }
  const plant = activePlant();
  return transact((db) => {
    const c: CostCentre = { id: newId('cc'), plant, name, active: true, createdAt: nowIso() };
    db.costCentres[c.id] = c;
    return c;
  });
}

function setActive(id: string, active: boolean): CostCentre {
  requireRole(...ACCOUNTS_ROLES);
  plantCostCentre(id);
  return transact((db) => {
    db.costCentres[id].active = active;
    return db.costCentres[id];
  });
}

/** Deactivate: no new allocations to it; past vouchers keep it (and the summary still shows it). */
export const deactivateCostCentre = (id: string): CostCentre => setActive(id, false);
export const reactivateCostCentre = (id: string): CostCentre => setActive(id, true);

/**
 * Validate a Cost Allocation against a taxable value. No lines → undefined (Unallocated).
 * Throws ValidationError `{ field: 'costAllocation' }` unless it adds up exactly (to the paisa).
 */
export function buildCostAllocation(input: CostAllocationInput | undefined, taxable: number): CostAllocation | undefined {
  if (!input?.lines?.length) return undefined;
  if (input.mode !== 'AMOUNT' && input.mode !== 'PCT') throw new ValidationError('Pick allocation by amount or %', { field: 'costAllocation' });
  input.lines.forEach((l, i) => {
    const c = l.costCentreId ? getDb().costCentres?.[l.costCentreId] : undefined;
    if (!c || c.plant !== activePlant()) throw new ValidationError(`Line ${i + 1}: pick a cost centre`, { field: 'costAllocation', line: i });
    if (!c.active) throw new ValidationError(`Line ${i + 1}: ${c.name} is inactive`, { field: 'costAllocation', line: i });
  });
  const check = checkAllocation(input, taxable);
  if (check.error) throw new ValidationError(check.error, { field: 'costAllocation' });
  return toAllocation(input, check);
}

// ───────────────────────────── Summary ─────────────────────────────

export const UNALLOCATED = 'Unallocated';

export interface CostCentreVoucherRow {
  voucherId: string;
  no?: string;
  date: string;
  party?: string;
  billNo?: string;
  amount: number;
  href: string;
}

export interface CostCentreSummaryRow {
  /** null for the Unallocated row. */
  costCentreId: string | null;
  name: string;
  active: boolean;
  total: number;
  vouchers: CostCentreVoucherRow[];
}

export interface CostCentreSummary {
  from?: string;
  to?: string;
  rows: CostCentreSummaryRow[];
  total: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Story 32: posted Direct expenses in the date range (voucher date, inclusive), totalled per cost centre.
 * Every active centre is listed; an inactive one only if it has spend. Unallocated comes last.
 */
export function costCentreSummary(q: { from?: string; to?: string } = {}): CostCentreSummary {
  requireRole(...ACCOUNTS_ROLES);
  const plant = activePlant();
  const rows = new Map<string | null, CostCentreSummaryRow>();
  for (const c of listCostCentres({ includeInactive: true })) rows.set(c.id, { costCentreId: c.id, name: c.name, active: c.active, total: 0, vouchers: [] });
  const unallocated: CostCentreSummaryRow = { costCentreId: null, name: UNALLOCATED, active: true, total: 0, vouchers: [] };

  const vouchers = Object.values(getDb().vouchers ?? {})
    .filter((v) => v.plant === plant && v.type === 'DE' && v.status === 'POSTED' && v.expense
      && (!q.from || v.date >= q.from) && (!q.to || v.date <= q.to))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.no ?? '').localeCompare(b.no ?? ''));
  for (const v of vouchers) {
    const base = { voucherId: v.id, no: v.no, date: v.date, party: v.expense!.billFrom.name, billNo: v.expense!.billNo, href: `/accounts/vouchers/${v.id}` };
    const shares = v.costAllocation?.lines.length ? v.costAllocation.lines : [{ costCentreId: null, amount: v.expense!.totals.taxable }];
    for (const s of shares) {
      const row = (s.costCentreId && rows.get(s.costCentreId)) || unallocated;
      row.total = r2(row.total + s.amount);
      row.vouchers.push({ ...base, amount: s.amount });
    }
  }
  const list = [...rows.values()].filter((r) => r.active || r.vouchers.length);
  list.push(unallocated);
  return { from: q.from, to: q.to, rows: list, total: r2(list.reduce((s, r) => s + r.total, 0)) };
}
