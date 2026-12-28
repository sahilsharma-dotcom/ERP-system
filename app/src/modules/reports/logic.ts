/**
 * Reports lane: pure calculations (S-A0 … S-A3). No store access here; service.ts feeds plain data in.
 */
import { DOWNTIME_REASONS, type DowntimeReason, type ShiftLog } from '@/types';
import { addDays } from '@/lib/time';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ───────────────────────────── Date ranges ─────────────────────────────
export type RangePreset = '7D' | '30D' | 'MTD' | 'FY' | 'CUSTOM';
export interface DateRange { from: string; to: string }

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: '7D', label: '7 days' },
  { value: '30D', label: '30 days' },
  { value: 'MTD', label: 'This month' },
  { value: 'FY', label: 'This FY' },
  { value: 'CUSTOM', label: 'Custom' },
];

/** Inclusive date range for a preset, ending today. FY = Indian financial year (from 1 April). */
export function rangeForPreset(preset: Exclude<RangePreset, 'CUSTOM'>, today: string): DateRange {
  const [y, m] = today.split('-').map(Number);
  switch (preset) {
    case '7D': return { from: addDays(today, -6), to: today };
    case '30D': return { from: addDays(today, -29), to: today };
    case 'MTD': return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'FY': return { from: `${m >= 4 ? y : y - 1}-04-01`, to: today };
  }
}

export const inRange = (date: string, r: Partial<DateRange>): boolean =>
  (!r.from || date >= r.from) && (!r.to || date <= r.to);

// ───────────────────────────── CSV ─────────────────────────────
const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (header: string[], lines: (string | number | null | undefined)[][]): string =>
  [header, ...lines].map((l) => l.map(csvCell).join(',')).join('\n') + '\n';

// ───────────────────────────── S-A0 Yield ─────────────────────────────
export type YieldGroupBy = 'MACHINE' | 'STAGE' | 'SHIFT' | 'DAY';

export interface YieldRow {
  key: string;
  label: string;
  logs: number;
  inputKg: number;
  outputKg: number;
  wasteKg: number;
  /** Σoutput ÷ Σinput × 100 (weighted). Null when there is no input. */
  yieldPct: number | null;
  /** Input-weighted machine target. Null when no target is known. */
  targetPct: number | null;
  gapPts: number | null;
  downtimeMin: number;
}

export interface YieldContext {
  machines?: { id: string; name: string; targetYield: number }[];
  stages?: { id: string; name: string; order: number }[];
}

function aggregate(key: string, label: string, logs: ShiftLog[], target: (l: ShiftLog) => number | undefined): YieldRow {
  const inputKg = sum(logs.map((l) => l.input.kg));
  const outputKg = sum(logs.map((l) => l.output.kg));
  const wasteKg = sum(logs.flatMap((l) => l.waste.map((w) => w.kg)));
  const yieldPct = inputKg > 0 ? (outputKg / inputKg) * 100 : null;
  const withT = logs.filter((l) => target(l) !== undefined);
  const tIn = sum(withT.map((l) => l.input.kg));
  const targetPct = withT.length ? (tIn > 0 ? sum(withT.map((l) => l.input.kg * target(l)!)) / tIn : sum(withT.map((l) => target(l)!)) / withT.length) : null;
  return {
    key, label, logs: logs.length, inputKg, outputKg, wasteKg, yieldPct, targetPct,
    gapPts: yieldPct !== null && targetPct !== null ? yieldPct - targetPct : null,
    downtimeMin: sum(logs.flatMap((l) => l.downtime.map((d) => d.minutes))),
  };
}

/** TC-SA0-01..03: group shift logs and total them; yield is weighted, target is input-weighted. */
export function yieldReport(logs: ShiftLog[], groupBy: YieldGroupBy, ctx: YieldContext = {}): { rows: YieldRow[]; total: YieldRow } {
  const mById = new Map((ctx.machines ?? []).map((m) => [m.id, m]));
  const sById = new Map((ctx.stages ?? []).map((s) => [s.id, s]));
  const target = (l: ShiftLog) => mById.get(l.machineId)?.targetYield;
  const keyOf = (l: ShiftLog): string =>
    groupBy === 'MACHINE' ? l.machineId : groupBy === 'STAGE' ? l.stage : groupBy === 'SHIFT' ? l.shift : l.date;
  const labelOf = (k: string): string =>
    groupBy === 'MACHINE' ? mById.get(k)?.name ?? k : groupBy === 'STAGE' ? sById.get(k)?.name ?? k : groupBy === 'SHIFT' ? `Shift ${k}` : k;

  const groups = new Map<string, ShiftLog[]>();
  for (const l of logs) {
    const k = keyOf(l);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(l);
  }
  const rows = [...groups.entries()].map(([k, ls]) => aggregate(k, labelOf(k), ls, target));
  rows.sort((a, b) => {
    if (groupBy === 'STAGE') return (sById.get(a.key)?.order ?? 99) - (sById.get(b.key)?.order ?? 99) || a.label.localeCompare(b.label);
    if (groupBy === 'MACHINE') return a.label.localeCompare(b.label, undefined, { numeric: true });
    return a.key.localeCompare(b.key);
  });
  return { rows, total: aggregate('TOTAL', 'Total', logs, target) };
}

// ───────────────────────────── S-A1 Purchases ─────────────────────────────
/** Weighted average ₹/kg = Σ(kg×rate) ÷ Σkg, 2 decimals. Null when no kg. */
export function weightedAvgRate(points: { kg: number; rate: number }[]): number | null {
  const kg = sum(points.map((p) => p.kg));
  if (kg <= 0) return null;
  return round2(sum(points.map((p) => p.kg * p.rate)) / kg);
}

export interface PurchaseLineIn { itemId: string; gradeId?: string; kg: number; rate: number; registered: boolean; itemName?: string; gradeName?: string }

export interface GradeRow {
  key: string;
  itemId: string;
  itemName: string;
  gradeId?: string;
  gradeName: string;
  kg: number;
  value: number;
  avgRate: number | null;
  minRate: number;
  maxRate: number;
  lines: number;
  registeredKg: number;
  registeredValue: number;
  unregisteredKg: number;
  unregisteredValue: number;
}

/** Grade-level view: one row per item × grade with the weighted average rate and the registration split. */
export function gradeSummary(lines: PurchaseLineIn[]): GradeRow[] {
  const groups = new Map<string, PurchaseLineIn[]>();
  for (const l of lines) {
    const k = `${l.itemId}|${l.gradeId ?? ''}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(l);
  }
  return [...groups.entries()].map(([key, ls]) => {
    const reg = ls.filter((l) => l.registered);
    const unreg = ls.filter((l) => !l.registered);
    const val = (xs: PurchaseLineIn[]) => round2(sum(xs.map((l) => l.kg * l.rate)));
    return {
      key, itemId: ls[0].itemId, itemName: ls[0].itemName ?? ls[0].itemId, gradeId: ls[0].gradeId,
      gradeName: ls[0].gradeName ?? ls[0].gradeId ?? '—',
      kg: sum(ls.map((l) => l.kg)), value: val(ls), avgRate: weightedAvgRate(ls), lines: ls.length,
      minRate: Math.min(...ls.map((l) => l.rate)), maxRate: Math.max(...ls.map((l) => l.rate)),
      registeredKg: sum(reg.map((l) => l.kg)), registeredValue: val(reg),
      unregisteredKg: sum(unreg.map((l) => l.kg)), unregisteredValue: val(unreg),
    };
  }).sort((a, b) => b.value - a.value);
}

export interface Bucket { count: number; kg: number; taxable: number; total: number }

/** TC-SA1-02: registered / unregistered buckets and the grand total. */
export function registrationSplit(bills: { registered: boolean; kg: number; taxable: number; total: number }[]): { registered: Bucket; unregistered: Bucket; grand: Bucket } {
  const b = (xs: typeof bills): Bucket => ({
    count: xs.length, kg: sum(xs.map((x) => x.kg)), taxable: round2(sum(xs.map((x) => x.taxable))), total: round2(sum(xs.map((x) => x.total))),
  });
  return { registered: b(bills.filter((x) => x.registered)), unregistered: b(bills.filter((x) => !x.registered)), grand: b(bills) };
}

// ───────────────────────────── S-A2 Sales ─────────────────────────────
export interface MoneyTotals { count: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }

export function salesTotals(rows: { taxable: number; cgst: number; sgst: number; igst: number; total: number }[]): MoneyTotals {
  const s = (f: (r: (typeof rows)[number]) => number) => round2(sum(rows.map(f)));
  return { count: rows.length, taxable: s((r) => r.taxable), cgst: s((r) => r.cgst), sgst: s((r) => r.sgst), igst: s((r) => r.igst), total: s((r) => r.total) };
}

// ───────────────────────────── S-A3 Downtime ─────────────────────────────
export interface DowntimeIn { machineId: string; machineName: string; reason: DowntimeReason; minutes: number }

export interface DowntimePivot {
  machines: { id: string; name: string; cells: Partial<Record<DowntimeReason, number>>; total: number; pct: number }[];
  /** Columns: reasons with minutes, in the fixed DOWNTIME_REASONS order (colour follows the reason). */
  reasons: { reason: DowntimeReason; total: number; pct: number }[];
  grandTotal: number;
  isEmpty: boolean;
}

const pct = (part: number, whole: number) => (whole > 0 ? round2((part / whole) * 100) : 0);

/** TC-SA3-01/02: machine × reason minutes, totals and % of the grand total. */
export function downtimePivot(rows: DowntimeIn[]): DowntimePivot {
  const live = rows.filter((r) => r.minutes > 0);
  const grandTotal = sum(live.map((r) => r.minutes));
  const byM = new Map<string, { id: string; name: string; cells: Partial<Record<DowntimeReason, number>>; total: number }>();
  const byR = new Map<DowntimeReason, number>();
  for (const r of live) {
    const m = byM.get(r.machineId) ?? byM.set(r.machineId, { id: r.machineId, name: r.machineName, cells: {}, total: 0 }).get(r.machineId)!;
    m.cells[r.reason] = (m.cells[r.reason] ?? 0) + r.minutes;
    m.total += r.minutes;
    byR.set(r.reason, (byR.get(r.reason) ?? 0) + r.minutes);
  }
  return {
    machines: [...byM.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, undefined, { numeric: true })).map((m) => ({ ...m, pct: pct(m.total, grandTotal) })),
    reasons: DOWNTIME_REASONS.filter((r) => byR.has(r)).map((reason) => ({ reason, total: byR.get(reason)!, pct: pct(byR.get(reason)!, grandTotal) })),
    grandTotal,
    isEmpty: grandTotal === 0,
  };
}
