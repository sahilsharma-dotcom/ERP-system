/**
 * Weighbridge summary (Maharishi parity, ticket 15): trucks and net MT by purpose, per day, for a date range at the
 * active plant, with drill-down to the slips behind a cell. Store reads only.
 */
import { getDb } from '@/store/db';
import { activePlant } from '@/store/session';
import { inRange, summarise, type WeighSummary } from './logic.summary';
import { slip, type SlipView } from './service';
import type { WeighPurpose, WeighSlip } from './types';

export interface SummaryRange {
  /** IST dates, YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
}

const plantSlips = (): WeighSlip[] => Object.values(getDb().weighSlips ?? {}).filter((s) => s.plant === activePlant());

export function summary(r: SummaryRange): WeighSummary {
  return summarise(plantSlips(), r.from, r.to);
}

export interface SummarySlipsFilter extends SummaryRange {
  /** One day of the range. */
  date?: string;
  purpose?: WeighPurpose;
}

/** The completed slips behind a summary cell, newest first. */
export function summarySlips(f: SummarySlipsFilter): SlipView[] {
  return plantSlips()
    .filter((s) => s.status === 'COMPLETE' && inRange(s, f.from, f.to) && (!f.date || s.date === f.date) && (!f.purpose || s.purpose === f.purpose))
    .sort((a, b) => b.firstAt.localeCompare(a.firstAt) || b.id.localeCompare(a.id, undefined, { numeric: true }))
    .map((s) => slip(s.id));
}
