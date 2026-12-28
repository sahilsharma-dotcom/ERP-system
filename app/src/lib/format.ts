import { istWall } from './time';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DASH = '—';

/** Indian digit grouping (12,34,567) for the integer part of a non-negative number string. */
function groupIndian(intPart: string): string {
  if (intPart.length <= 3) return intPart;
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export function formatNumber(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return DASH;
  if (!Number.isFinite(n)) return '∞';
  const neg = n < 0;
  const [i, f] = Math.abs(n).toFixed(decimals).split('.');
  return `${neg ? '-' : ''}${groupIndian(i)}${f ? `.${f}` : ''}`;
}

/** ₹12,34,567.00 */
export function formatINR(n: number | null | undefined, decimals = 2): string {
  if (n === null || n === undefined || Number.isNaN(n)) return DASH;
  const s = formatNumber(Math.abs(n), decimals);
  return `${n < 0 ? '-' : ''}₹${s}`;
}

/** Compact rupees for tiles: ₹4.8 L, ₹1.2 Cr */
export function formatINRCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return DASH;
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)} L`;
  return formatINR(n, 0);
}

/** 12,250 kg */
export const formatKg = (kg: number | null | undefined, decimals = 0): string =>
  kg === null || kg === undefined || Number.isNaN(kg) ? DASH : `${formatNumber(kg, decimals)} kg`;

/** Input in kg → "12.25 MT" */
export const formatMT = (kg: number | null | undefined, decimals = 2): string =>
  kg === null || kg === undefined || Number.isNaN(kg) ? DASH : `${formatNumber(kg / 1000, decimals)} MT`;

export const formatQty = (qty: number | null | undefined, uom: string, decimals = 0): string =>
  qty === null || qty === undefined || Number.isNaN(qty) ? DASH : `${formatNumber(qty, decimals)} ${uom}`;

/** 82.66 → "82.7%" */
export const formatPct = (p: number | null | undefined, decimals = 1): string =>
  p === null || p === undefined || Number.isNaN(p) || !Number.isFinite(p) ? DASH : `${p.toFixed(decimals)}%`;

/** Signed points delta: −2.0 pts / +1.5 pts (uses a true minus sign). */
export function formatDeltaPts(d: number | null | undefined, decimals = 1): string {
  if (d === null || d === undefined || Number.isNaN(d)) return DASH;
  const s = Math.abs(d).toFixed(decimals);
  return `${d < 0 ? '−' : d > 0 ? '+' : '±'}${s} pts`;
}

/** DD-MMM-YYYY in IST. Accepts Date, ISO string or YYYY-MM-DD. */
export function formatDate(d: Date | string | number | null | undefined): string {
  if (d === null || d === undefined || d === '') return DASH;
  let y: number, m: number, day: number;
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    [y, m, day] = [+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)];
  } else {
    const date = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(date.getTime())) return DASH;
    const w = istWall(date);
    [y, m, day] = [w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()];
  }
  return `${String(day).padStart(2, '0')}-${MONTHS[m]}-${y}`;
}

/** 23-Dec-2026 10:05 (IST) */
export function formatDateTime(d: Date | string | number | null | undefined): string {
  if (d === null || d === undefined || d === '') return DASH;
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return DASH;
  const w = istWall(date);
  return `${formatDate(date)} ${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}`;
}

/** 10:05 (IST) */
export function formatTime(d: Date | string | number | null | undefined): string {
  if (d === null || d === undefined || d === '') return DASH;
  const w = istWall(d instanceof Date ? d : new Date(d));
  return `${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}`;
}
