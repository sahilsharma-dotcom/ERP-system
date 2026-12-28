/** Pure inventory rules (S-40, S-41, S-43). No store access. */
import { formatNumber } from '@/lib/format';
import { istDate } from '@/lib/time';
import type { Item, RefType, StockMovement } from '@/types';

const r3 = (n: number) => Math.round(n * 1000) / 1000;

// ───────────── S-40 alternative UOM ─────────────

/** Quantity in the item's alternative UOM, e.g. 90,000 kg → "360 bales". `null` when the item has none. */
export function toAltUom(qty: number, item: Pick<Item, 'altUom'>): string | null {
  const alt = item.altUom;
  if (!alt || !alt.factor) return null;
  const v = qty / alt.factor;
  const decimals = Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1;
  return `${formatNumber(v, decimals)} ${alt.uom}`;
}

/** Kg for a quantity in the item's base UOM (non-kg items use kgPerUnit, else 0). */
export function toKg(qty: number, item: Pick<Item, 'uom' | 'kgPerUnit'>): number {
  if (item.uom === 'kg') return qty;
  return item.kgPerUnit ? qty * item.kgPerUnit : 0;
}

// ───────────── S-41 ledger ─────────────

export interface LedgerRow {
  id: string;
  at: string;
  date: string;
  refType: RefType;
  refId: string;
  refNo?: string;
  zoneId: string;
  gradeId?: string;
  lotId?: string;
  inQty: number;
  outQty: number;
  balance: number;
}

export interface LedgerMath {
  opening: number;
  closing: number;
  totalIn: number;
  totalOut: number;
  rows: LedgerRow[];
}

/**
 * Running-balance ledger. `from`/`to` are IST dates (inclusive). Opening = balance of all
 * movements dated before `from`; movements after `to` are excluded.
 */
export function buildLedger(movements: StockMovement[], range: { from?: string; to?: string } = {}): LedgerMath {
  const sorted = [...movements].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id.localeCompare(b.id)));
  let opening = 0;
  let balance = 0;
  let totalIn = 0;
  let totalOut = 0;
  const rows: LedgerRow[] = [];
  for (const m of sorted) {
    const date = istDate(m.at);
    if (range.from && date < range.from) {
      opening += m.qty;
      continue;
    }
    if (range.to && date > range.to) continue;
    if (rows.length === 0) balance = opening;
    balance = r3(balance + m.qty);
    if (m.qty > 0) totalIn += m.qty;
    else totalOut -= m.qty;
    rows.push({
      id: m.id, at: m.at, date, refType: m.refType, refId: m.refId, refNo: m.refNo, zoneId: m.zoneId, gradeId: m.gradeId,
      lotId: m.lotId, inQty: m.qty > 0 ? m.qty : 0, outQty: m.qty < 0 ? -m.qty : 0, balance,
    });
  }
  opening = r3(opening);
  return { opening, closing: rows.length ? balance : opening, totalIn: r3(totalIn), totalOut: r3(totalOut), rows };
}

// ───────────── S-43 cover ─────────────

export type CoverBand = 'RED' | 'AMBER' | 'OK';

/** Stock ÷ daily consumption. Zero or negative consumption → Infinity. */
export function daysOfCover(stock: number, dailyConsumption: number): number {
  if (!(dailyConsumption > 0)) return Infinity;
  return Math.round((stock / dailyConsumption) * 1000) / 1000;
}

/** Red below 2 days, amber below 5, else OK. */
export function coverBand(days: number): CoverBand {
  if (days < 2) return 'RED';
  if (days < 5) return 'AMBER';
  return 'OK';
}

/** Days of cover shown with 1 decimal, "∞" when there is no consumption. */
export const formatCover = (days: number): string => (Number.isFinite(days) ? `${days.toFixed(1)} d` : '∞');
