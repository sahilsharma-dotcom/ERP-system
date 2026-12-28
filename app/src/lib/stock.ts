/**
 * The stock ledger (S-01 AC3). `postStockMovement` is the ONLY way stock changes
 * (guarded by an architecture test). All reads go through `getStock` / `stockBalances`.
 */
import { AppError } from './errors';
import { getDb, transact, newId } from '@/store/db';
import { getSession } from '@/store/session';
import { nowIso } from './time';
import type { PlantCode, RefType, StockMovement } from '@/types';

export class InsufficientStockError extends AppError {
  constructor(message = 'Not enough stock', details?: unknown) {
    super('INSUFFICIENT_STOCK', message, details);
  }
}
/** Raised by the ledger itself when a movement would take a balance below zero. */
export class NegativeStockError extends InsufficientStockError {
  constructor(message = 'Stock cannot go negative', details?: unknown) {
    super(message, details);
    (this as { code: string }).code = 'NEGATIVE_STOCK';
  }
}
export class UnknownRefError extends AppError {
  constructor(message = 'Unknown item or zone', details?: unknown) {
    super('UNKNOWN_REF', message, details);
  }
}
export class InvalidQtyError extends AppError {
  constructor(message = 'Quantity must be a non-zero number', details?: unknown) {
    super('INVALID_QTY', message, details);
  }
}
export class LotBlockedError extends AppError {
  constructor(message = 'This lot is on hold and cannot be moved', details?: unknown) {
    super('LOT_BLOCKED', message, details);
  }
}

export interface MovementInput {
  itemId: string;
  gradeId?: string;
  zoneId: string;
  lotId?: string;
  qty: number;
  uom: string;
  refType: RefType;
  refId: string;
  refNo?: string;
  reservedFor?: string;
  /** Defaults to now. */
  at?: string;
  /** Defaults to the active plant. */
  plant?: PlantCode;
}

export interface StockFilter {
  plant?: PlantCode;
  itemId?: string;
  gradeId?: string;
  zoneId?: string;
  lotId?: string;
  /** Exclude stock in blocked lots (HOLD, RM awaiting QC). */
  available?: boolean;
  /** Match reservation: a SO line id, or `null` for free (unreserved) stock only. */
  reservedFor?: string | null;
  /** Only movements at or before this instant (ISO). */
  asOf?: string;
}

const scopePlant = (p?: PlantCode): PlantCode | undefined => p ?? getSession()?.plant;

function matches(m: StockMovement, f: StockFilter, plant: PlantCode | undefined): boolean {
  if (plant && m.plant !== plant) return false;
  if (f.itemId && m.itemId !== f.itemId) return false;
  if (f.gradeId && m.gradeId !== f.gradeId) return false;
  if (f.zoneId && m.zoneId !== f.zoneId) return false;
  if (f.lotId && m.lotId !== f.lotId) return false;
  if (f.reservedFor !== undefined && (m.reservedFor ?? null) !== f.reservedFor) return false;
  if (f.asOf && m.at > f.asOf) return false;
  if (f.available && m.lotId && getDb().lots[m.lotId]?.blocked) return false;
  return true;
}

/** Movements matching a filter, oldest first. */
export function listMovements(f: StockFilter = {}): StockMovement[] {
  const plant = scopePlant(f.plant);
  return Object.values(getDb().stockMovements)
    .filter((m) => matches(m, f, plant))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** Balance for a filter (sum of matching movement qty). */
export function getStock(f: StockFilter = {}): number {
  const plant = scopePlant(f.plant);
  let total = 0;
  for (const m of Object.values(getDb().stockMovements)) if (matches(m, f, plant)) total += m.qty;
  return Math.round(total * 1000) / 1000;
}

export interface StockBalanceRow {
  plant: PlantCode;
  itemId: string;
  gradeId?: string;
  zoneId: string;
  lotId?: string;
  reservedFor?: string;
  qty: number;
  blocked: boolean;
  lastMovementAt: string;
}

/** Non-zero balances grouped by item × grade × zone × lot × reservation. */
export function stockBalances(f: StockFilter = {}): StockBalanceRow[] {
  const rows = new Map<string, StockBalanceRow>();
  const lots = getDb().lots;
  for (const m of listMovements(f)) {
    const key = [m.itemId, m.gradeId ?? '', m.zoneId, m.lotId ?? '', m.reservedFor ?? ''].join('|');
    const r = rows.get(key);
    if (r) {
      r.qty += m.qty;
      if (m.at > r.lastMovementAt) r.lastMovementAt = m.at;
    } else {
      rows.set(key, {
        plant: m.plant, itemId: m.itemId, gradeId: m.gradeId, zoneId: m.zoneId, lotId: m.lotId,
        reservedFor: m.reservedFor, qty: m.qty, blocked: !!(m.lotId && lots[m.lotId]?.blocked), lastMovementAt: m.at,
      });
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, qty: Math.round(r.qty * 1000) / 1000 }))
    .filter((r) => r.qty !== 0)
    .sort((a, b) => a.itemId.localeCompare(b.itemId) || (a.gradeId ?? '').localeCompare(b.gradeId ?? '') || a.zoneId.localeCompare(b.zoneId) || (a.lotId ?? '').localeCompare(b.lotId ?? ''));
}

/**
 * Post one movement. Validates refs, qty, lot blocking and non-negativity at the
 * item × grade × zone × lot × reservation level. Joins the caller's transaction.
 */
export function postStockMovement(input: MovementInput): StockMovement {
  return transact((db) => {
    const plant = scopePlant(input.plant);
    if (!plant) throw new UnknownRefError('No plant in scope for the stock movement');
    const item = db.items[input.itemId];
    if (!item || item.plant !== plant) throw new UnknownRefError(`Unknown item "${input.itemId}"`);
    const zone = db.zones[input.zoneId];
    if (!zone || zone.plant !== plant) throw new UnknownRefError(`Unknown zone "${input.zoneId}"`);
    if (input.gradeId && !db.grades[input.gradeId]) throw new UnknownRefError(`Unknown grade "${input.gradeId}"`);
    if (typeof input.qty !== 'number' || !Number.isFinite(input.qty) || input.qty === 0) throw new InvalidQtyError();
    if (input.lotId) {
      const lot = db.lots[input.lotId];
      if (!lot) throw new UnknownRefError(`Unknown lot "${input.lotId}"`);
      if (input.qty < 0 && lot.blocked) throw new LotBlockedError(`Lot ${lot.lotNo} is blocked (${lot.qcStatus})`);
    }
    if (input.qty < 0) {
      const bal = bucketBalance(plant, input);
      if (bal + input.qty < -1e-9) {
        throw new NegativeStockError(`Only ${bal} ${input.uom} of ${item.name} available in ${zone.name}`, { available: bal });
      }
    }
    const mv: StockMovement = {
      id: newId('mv'), plant, itemId: input.itemId, gradeId: input.gradeId, zoneId: input.zoneId, lotId: input.lotId,
      qty: input.qty, uom: input.uom, refType: input.refType, refId: input.refId, refNo: input.refNo,
      reservedFor: input.reservedFor, at: input.at ?? nowIso(),
    };
    for (const k of Object.keys(mv) as (keyof StockMovement)[]) if (mv[k] === undefined) delete mv[k];
    db.stockMovements[mv.id] = mv;
    return mv;
  });
}

/** Balance of the exact ledger bucket a movement touches (undefined grade/lot/reservation = none). */
function bucketBalance(plant: PlantCode, i: MovementInput): number {
  let t = 0;
  for (const m of Object.values(getDb().stockMovements)) {
    if (
      m.plant === plant && m.itemId === i.itemId && m.zoneId === i.zoneId &&
      (m.gradeId ?? null) === (i.gradeId ?? null) && (m.lotId ?? null) === (i.lotId ?? null) &&
      (m.reservedFor ?? null) === (i.reservedFor ?? null)
    ) t += m.qty;
  }
  return t;
}

/**
 * Take `qty` OUT of item × grade × zone across buckets, oldest first: unlotted stock,
 * then lots FIFO by producedAt. Blocked lots are skipped; only stock with the same
 * `reservedFor` (default: free stock) is used. Throws InsufficientStockError if short
 * (nothing posted). Pass `lotId` to take from one lot only.
 */
export function consumeFifo(input: MovementInput): StockMovement[] {
  return transact(() => {
    const qty = Math.abs(input.qty);
    if (input.lotId) return [postStockMovement({ ...input, qty: -qty })];
    const plant = scopePlant(input.plant)!;
    const lots = getDb().lots;
    const buckets = stockBalances({ plant, itemId: input.itemId, zoneId: input.zoneId })
      .filter((r) => (r.gradeId ?? null) === (input.gradeId ?? null))
      .filter((r) => (r.reservedFor ?? null) === (input.reservedFor ?? null))
      .filter((r) => r.qty > 0 && !r.blocked)
      .sort((a, b) => {
        if (!a.lotId) return -1;
        if (!b.lotId) return 1;
        return (lots[a.lotId]?.producedAt ?? '').localeCompare(lots[b.lotId]?.producedAt ?? '');
      });
    const available = Math.round(buckets.reduce((s, b) => s + b.qty, 0) * 1000) / 1000;
    if (available + 1e-9 < qty) throw new InsufficientStockError(`Only ${available} ${input.uom} available`, { available });
    let need = qty;
    const out: StockMovement[] = [];
    for (const b of buckets) {
      if (need <= 1e-9) break;
      const take = Math.min(b.qty, need);
      out.push(postStockMovement({ ...input, lotId: b.lotId, qty: -take }));
      need -= take;
    }
    return out;
  });
}
