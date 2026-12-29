/** Pure weighbridge summary (ticket 15): trucks and net kg by purpose, per day. No store access. */
import { PURPOSES } from './logic';
import type { WeighPurpose, WeighSlip } from './types';

export interface SummaryCell {
  trucks: number;
  netKg: number;
}
export type PurposeCells = Record<WeighPurpose, SummaryCell>;
export interface SummaryDay {
  /** IST date, YYYY-MM-DD. */
  date: string;
  byPurpose: PurposeCells;
  total: SummaryCell;
}
export interface WeighSummary {
  from: string;
  to: string;
  /** Days with at least one completed slip, newest first. */
  days: SummaryDay[];
  totals: PurposeCells;
  total: SummaryCell;
  /** Scrap inward + RM inward. */
  inbound: SummaryCell;
  /** Sales dispatch + Scrap sale. */
  outbound: SummaryCell;
  /** Slips in the range still waiting for their second weight (not counted above). */
  open: number;
}

export const INBOUND: WeighPurpose[] = ['SCRAP_INWARD', 'RM_INWARD'];
export const OUTBOUND: WeighPurpose[] = ['SALES_DISPATCH', 'SCRAP_SALE'];

const cell = (): SummaryCell => ({ trucks: 0, netKg: 0 });
const cells = (): PurposeCells => Object.fromEntries(PURPOSES.map((p) => [p.value, cell()])) as PurposeCells;
const add = (c: SummaryCell, netKg: number) => {
  c.trucks += 1;
  c.netKg += netKg;
};
const sumOf = (c: PurposeCells, ps: WeighPurpose[]): SummaryCell =>
  ps.reduce((a, p) => ({ trucks: a.trucks + c[p].trucks, netKg: a.netKg + c[p].netKg }), cell());

/** In range = the slip's date (first weight, IST) within [from, to]. Only completed slips count as trucks and tonnage. */
export const inRange = (s: WeighSlip, from: string, to: string): boolean => s.date >= from && s.date <= to;

export function summarise(slips: WeighSlip[], from: string, to: string): WeighSummary {
  const byDay = new Map<string, SummaryDay>();
  const totals = cells();
  const total = cell();
  let open = 0;
  for (const s of slips) {
    if (!inRange(s, from, to)) continue;
    if (s.status !== 'COMPLETE') {
      open += 1;
      continue;
    }
    const net = s.net ?? 0;
    let d = byDay.get(s.date);
    if (!d) byDay.set(s.date, (d = { date: s.date, byPurpose: cells(), total: cell() }));
    add(d.byPurpose[s.purpose] ?? (d.byPurpose[s.purpose] = cell()), net);
    add(d.total, net);
    add(totals[s.purpose] ?? (totals[s.purpose] = cell()), net);
    add(total, net);
  }
  const days = [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
  return { from, to, days, totals, total, inbound: sumOf(totals, INBOUND), outbound: sumOf(totals, OUTBOUND), open };
}
