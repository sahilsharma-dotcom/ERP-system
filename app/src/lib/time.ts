import type { ShiftCode } from '@/types';

/**
 * All business dates are IST (UTC+05:30), whatever the machine time zone.
 * Use these helpers instead of `new Date().getDate()` etc.
 */
export const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 86400000;

export const now = (): Date => new Date();
export const nowIso = (): string => new Date().toISOString();

type DateLike = Date | string | number;
const toDate = (d: DateLike): Date => (d instanceof Date ? d : new Date(d));

/** Shift a Date so its UTC getters read IST wall-clock values. */
export const istWall = (d: DateLike): Date => new Date(toDate(d).getTime() + IST_OFFSET_MS);

/** IST calendar date `YYYY-MM-DD`. A bare `YYYY-MM-DD` input is returned as is. */
export function istDate(d: DateLike = now()): string {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  return istWall(d).toISOString().slice(0, 10);
}

/** Minutes since IST midnight. */
export const istMinutes = (d: DateLike = now()): number => {
  const w = istWall(d);
  return w.getUTCHours() * 60 + w.getUTCMinutes();
};

/** The instant of an IST wall-clock time on a date: istAt('2026-12-23', 6) → 06:00 IST. */
export const istAt = (date: string, hours = 0, minutes = 0): Date =>
  new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), hours, minutes) - IST_OFFSET_MS);

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(d.getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS);

export const today = (): string => istDate(now());

/** Shift windows (Open Question #6 default): A 06–14, B 14–22, C 22–06. */
export const SHIFTS: { code: ShiftCode; start: number; end: number; label: string }[] = [
  { code: 'A', start: 6, end: 14, label: 'Shift A · 06:00–14:00' },
  { code: 'B', start: 14, end: 22, label: 'Shift B · 14:00–22:00' },
  { code: 'C', start: 22, end: 30, label: 'Shift C · 22:00–06:00' },
];

/** The shift for a moment. Shift C belongs to the day it started (TC-S21-02). */
export function shiftFor(d: DateLike = now()): { shift: ShiftCode; shiftDate: string } {
  const mins = istMinutes(d);
  const date = istDate(d);
  if (mins >= 6 * 60 && mins < 14 * 60) return { shift: 'A', shiftDate: date };
  if (mins >= 14 * 60 && mins < 22 * 60) return { shift: 'B', shiftDate: date };
  return { shift: 'C', shiftDate: mins < 6 * 60 ? addDays(date, -1) : date };
}

/** [start, end) instants of a shift. */
export function shiftWindow(shiftDate: string, shift: ShiftCode): { start: Date; end: Date } {
  const s = SHIFTS.find((x) => x.code === shift)!;
  return { start: istAt(shiftDate, s.start), end: istAt(shiftDate, s.end) };
}

/** Elapsed minutes between two instants (floored). */
export const minutesBetween = (from: DateLike, to: DateLike = now()): number =>
  Math.max(0, Math.floor((toDate(to).getTime() - toDate(from).getTime()) / 60000));

/** "0 min", "45 min", "1 h 5 min", "2 d 3 h" */
export function formatDuration(mins: number): string {
  if (mins < 60) return `${mins} min`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  return h ? `${d} d ${h} h` : `${d} d`;
}
