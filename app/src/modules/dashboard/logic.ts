/**
 * Plant Head dashboard calculations (S-50 … S-55). Pure functions, no store access.
 * Periods use shift dates: a log belongs to the day its shift started (TC-S21-02).
 */
import { addDays, istAt, istDate, shiftFor, shiftWindow, SHIFTS } from '@/lib/time';
import type { DowntimeReason, ShiftCode, ShiftLog } from '@/types';

export type PeriodKind = 'SHIFT' | 'TODAY' | 'MTD';

export interface Period {
  kind: PeriodKind;
  start: Date;
  end: Date;
  /** Shift-date range covered (inclusive). */
  from: string;
  to: string;
  shift?: ShiftCode;
  shiftDate?: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const toMt = (kg: number) => round2(kg / 1000);

// ───────────────────────────── Periods (TC-E5-03 / 04) ─────────────────────────────

export function periodRange(kind: PeriodKind, now: Date = new Date()): Period {
  if (kind === 'SHIFT') {
    const { shift, shiftDate } = shiftFor(now);
    const w = shiftWindow(shiftDate, shift);
    return { kind, start: w.start, end: w.end, from: shiftDate, to: shiftDate, shift, shiftDate };
  }
  const today = istDate(now);
  const from = kind === 'TODAY' ? today : `${today.slice(0, 8)}01`;
  return { kind, start: istAt(from), end: now, from, to: today };
}

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

export function previousPeriod(p: Period): Period {
  if (p.kind === 'SHIFT') {
    const idx = SHIFTS.findIndex((s) => s.code === p.shift);
    const prevShift = idx === 0 ? SHIFTS[2].code : SHIFTS[idx - 1].code;
    const prevDate = idx === 0 ? addDays(p.shiftDate!, -1) : p.shiftDate!;
    const w = shiftWindow(prevDate, prevShift);
    return { kind: 'SHIFT', start: w.start, end: w.end, from: prevDate, to: prevDate, shift: prevShift, shiftDate: prevDate };
  }
  if (p.kind === 'TODAY') {
    const d = addDays(p.from, -1);
    return { kind: 'TODAY', start: istAt(d), end: istAt(p.from), from: d, to: d };
  }
  // MTD → the same days of the previous month (clamped to its length).
  const y = +p.from.slice(0, 4);
  const m0 = +p.from.slice(5, 7) - 1;
  const py = m0 === 0 ? y - 1 : y;
  const pm0 = m0 === 0 ? 11 : m0 - 1;
  const day = Math.min(+p.to.slice(8, 10), daysInMonth(py, pm0));
  const mm = String(pm0 + 1).padStart(2, '0');
  const from = `${py}-${mm}-01`;
  const to = `${py}-${mm}-${String(day).padStart(2, '0')}`;
  const offset = p.end.getTime() - istAt(p.to).getTime();
  return { kind: 'MTD', start: istAt(from), end: new Date(istAt(to).getTime() + offset), from, to };
}

export function logsInPeriod<T extends Pick<ShiftLog, 'date' | 'shift'>>(logs: T[], p: Period): T[] {
  if (p.kind === 'SHIFT') return logs.filter((l) => l.date === p.shiftDate && l.shift === p.shift);
  return logs.filter((l) => l.date >= p.from && l.date <= p.to);
}

// ───────────────────────────── KPIs (TC-E5-01 / 02) ─────────────────────────────

export interface StageMeta {
  id: string;
  name: string;
  order: number;
  isFirst?: boolean;
  isFinal?: boolean;
}

type KpiLog = Pick<ShiftLog, 'stage' | 'input' | 'output' | 'waste'>;

export interface Kpis {
  inputMt: number | null;
  outputMt: number | null;
  yieldPct: number | null;
  processLossPct: number | null;
  scrapMt: number | null;
  reusableMt: number | null;
  logCount: number;
}

export function kpis(logs: KpiLog[], stages: StageMeta[]): Kpis {
  const first = new Set(stages.filter((s) => s.isFirst).map((s) => s.id));
  const final = new Set(stages.filter((s) => s.isFinal).map((s) => s.id));
  const firstLogs = logs.filter((l) => first.has(l.stage));
  const finalLogs = logs.filter((l) => final.has(l.stage));
  const inputKg = firstLogs.reduce((s, l) => s + l.input.kg, 0);
  const outputKg = finalLogs.reduce((s, l) => s + l.output.kg, 0);
  let scrapKg = 0;
  let reusableKg = 0;
  for (const l of logs) for (const w of l.waste) {
    if (w.type === 'SELLABLE') scrapKg += w.kg;
    else if (w.type === 'REUSABLE') reusableKg += w.kg;
  }
  const hasIn = firstLogs.length > 0 && inputKg > 0;
  const hasOut = finalLogs.length > 0;
  return {
    inputMt: hasIn ? toMt(inputKg) : null,
    outputMt: hasOut ? toMt(outputKg) : null,
    yieldPct: hasIn && hasOut ? round1((outputKg / inputKg) * 100) : null,
    processLossPct: hasIn && hasOut ? round1(((inputKg - outputKg - scrapKg - reusableKg) / inputKg) * 100) : null,
    scrapMt: logs.length ? toMt(scrapKg) : null,
    reusableMt: logs.length ? toMt(reusableKg) : null,
    logCount: logs.length,
  };
}

/** current − previous, null when either side is missing. */
export function delta(cur: number | null, prev: number | null, decimals = 1): number | null {
  if (cur === null || prev === null) return null;
  const f = 10 ** decimals;
  return Math.round((cur - prev) * f) / f;
}

// ───────────────────────────── Yield chain (S-51) ─────────────────────────────

export interface ChainNode {
  /** 'INPUT' for the first node, else the stage id (or ids joined by '+' for merged final stages). */
  key: string;
  stageIds: string[];
  name: string;
  outputMt: number | null;
  /** The stage's own output ÷ its own input, 1 decimal. Null for the input node or a stage with no data. */
  yieldPct: number | null;
  lossMt: number | null;
  hasData: boolean;
}

export function stageChain(logs: KpiLog[], stages: StageMeta[]): ChainNode[] {
  const ordered = [...stages].sort((a, b) => a.order - b.order);
  const first = ordered.find((s) => s.isFirst) ?? ordered[0];
  if (!first) return [];
  const finals = ordered.filter((s) => s.isFinal);
  const middle = ordered.filter((s) => !s.isFinal);
  const groups: { key: string; stageIds: string[]; name: string }[] = middle.map((s) => ({ key: s.id, stageIds: [s.id], name: s.name }));
  if (finals.length) groups.push({ key: finals.map((s) => s.id).join('+'), stageIds: finals.map((s) => s.id), name: finals.map((s) => s.name).join(' + ') });

  const firstLogs = logs.filter((l) => l.stage === first.id);
  const inKg = firstLogs.reduce((s, l) => s + l.input.kg, 0);
  const nodes: ChainNode[] = [{
    key: 'INPUT', stageIds: [first.id], name: `${first.name} input`,
    outputMt: firstLogs.length ? toMt(inKg) : null, yieldPct: null, lossMt: null, hasData: firstLogs.length > 0,
  }];
  for (const g of groups) {
    const gl = logs.filter((l) => g.stageIds.includes(l.stage));
    if (!gl.length) {
      nodes.push({ ...g, outputMt: null, yieldPct: null, lossMt: null, hasData: false });
      continue;
    }
    // A stage's own output ÷ its own input: robust to WIP buffering between stages.
    const gin = gl.reduce((s, l) => s + l.input.kg, 0);
    const gout = gl.reduce((s, l) => s + l.output.kg, 0);
    nodes.push({
      ...g, outputMt: toMt(gout), hasData: true,
      yieldPct: gin > 0 ? round1((gout / gin) * 100) : null,
      lossMt: toMt(gin - gout),
    });
  }
  return nodes;
}

export interface WorstStage {
  gaps: Record<string, number>;
  worst: string | null;
}

/** Gap = stage yield − target (points). Worst = the most negative gap (only stages with data). */
export function worstStage(chain: ChainNode[], targets: Record<string, number>): WorstStage {
  const gaps: Record<string, number> = {};
  let worst: string | null = null;
  for (const n of chain) {
    if (n.key === 'INPUT' || n.yieldPct === null) continue;
    const ts = n.stageIds.map((id) => targets[id]).filter((t): t is number => typeof t === 'number');
    if (!ts.length) continue;
    const target = ts.reduce((s, t) => s + t, 0) / ts.length;
    gaps[n.key] = round1(n.yieldPct - target);
    if (worst === null || gaps[n.key] < gaps[worst]) worst = n.key;
  }
  return { gaps, worst };
}

/** Plant yield target = product of the stage targets along the chain (merged finals averaged). */
export function chainTarget(stages: StageMeta[], targets: Record<string, number>): number | null {
  const ordered = [...stages].sort((a, b) => a.order - b.order);
  const finals = ordered.filter((s) => s.isFinal).map((s) => targets[s.id]).filter((t): t is number => typeof t === 'number');
  let f = 1;
  let any = false;
  for (const s of ordered.filter((x) => !x.isFinal && !(x as { optional?: boolean }).optional)) {
    const t = targets[s.id];
    if (typeof t !== 'number') continue;
    f *= t / 100;
    any = true;
  }
  if (finals.length) {
    f *= finals.reduce((s, t) => s + t, 0) / finals.length / 100;
    any = true;
  }
  return any ? round1(f * 100) : null;
}

// ───────────────────────────── Trend (S-52) ─────────────────────────────

export interface MachineMeta {
  id: string;
  name: string;
  stage: string;
  targetYield: number;
  code?: string;
}

export interface YieldSeries {
  machineId: string;
  name: string;
  target: number;
  points: (number | null)[];
}

export interface DailySeries {
  dates: string[];
  series: YieldSeries[];
}

/** One series per machine in the stage; a day with no log is null (TC-S52-01). Window ends `today`. */
export function dailyYieldSeries(logs: Pick<ShiftLog, 'date' | 'machineId' | 'input' | 'output'>[], machines: MachineMeta[], stage: string, days: number, today: string): DailySeries {
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
  const idx = new Map(dates.map((d, i) => [d, i]));
  const ms = machines.filter((m) => m.stage === stage);
  const series = ms.map((m) => {
    const inp = new Array<number>(days).fill(0);
    const out = new Array<number>(days).fill(0);
    const has = new Array<boolean>(days).fill(false);
    for (const l of logs) {
      if (l.machineId !== m.id) continue;
      const i = idx.get(l.date);
      if (i === undefined) continue;
      inp[i] += l.input.kg;
      out[i] += l.output.kg;
      has[i] = true;
    }
    return { machineId: m.id, name: m.name, target: m.targetYield, points: has.map((h, i) => (h && inp[i] > 0 ? round1((out[i] / inp[i]) * 100) : null)) };
  });
  return { dates, series };
}

// ───────────────────────────── Line table (S-53) ─────────────────────────────

export interface LineRow {
  machineId: string;
  machineName: string;
  stage: string;
  stageName: string;
  stageOrder: number;
  logged: boolean;
  logId?: string;
  inputKg: number | null;
  outputKg: number | null;
  yieldPct: number | null;
  target: number;
  gap: number | null;
  downtimeMin: number | null;
  supervisor: string | null;
}

export function lineRows(logs: ShiftLog[], machines: MachineMeta[], stages: StageMeta[], shiftDate: string, shift: ShiftCode): LineRow[] {
  const st = new Map(stages.map((s) => [s.id, s]));
  const cur = new Map(logs.filter((l) => l.date === shiftDate && l.shift === shift).map((l) => [l.machineId, l]));
  return sortByGap(machines.map((m): LineRow => {
    const l = cur.get(m.id);
    const s = st.get(m.stage);
    const base = { machineId: m.id, machineName: m.name, stage: m.stage, stageName: s?.name ?? m.stage, stageOrder: s?.order ?? 99, target: m.targetYield };
    if (!l) return { ...base, logged: false, inputKg: null, outputKg: null, yieldPct: null, gap: null, downtimeMin: null, supervisor: null };
    return {
      ...base, logged: true, logId: l.id, inputKg: l.input.kg, outputKg: l.output.kg, yieldPct: l.yieldPct,
      gap: round1(l.yieldPct - m.targetYield), downtimeMin: l.downtime.reduce((a, d) => a + d.minutes, 0), supervisor: l.supervisor,
    };
  }));
}

/** Worst gap first; rows without a gap (not logged) after, in process order (TC-S53-02/03). */
export function sortByGap<T extends { gap: number | null; stageOrder?: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.gap === null && b.gap === null) return (a.stageOrder ?? 0) - (b.stageOrder ?? 0);
    if (a.gap === null) return 1;
    if (b.gap === null) return -1;
    return a.gap - b.gap;
  });
}

// ───────────────────────────── Downtime (S-55) ─────────────────────────────

export interface DowntimeInput {
  date: string;
  stage: string;
  minutes: number;
  reason: DowntimeReason;
}

export interface ReasonTotal {
  reason: DowntimeReason;
  minutes: number;
  events: number;
}

/** Minutes per reason over the last `days` days (incl. today), sorted descending (TC-S55-01). */
export function downtimeByReason(rows: DowntimeInput[], today: string, days = 7, stage?: string): ReasonTotal[] {
  const from = addDays(today, -(days - 1));
  const map = new Map<DowntimeReason, ReasonTotal>();
  for (const r of rows) {
    if (r.date < from || r.date > today || (stage && r.stage !== stage)) continue;
    const cur = map.get(r.reason) ?? { reason: r.reason, minutes: 0, events: 0 };
    cur.minutes += r.minutes;
    cur.events += 1;
    map.set(r.reason, cur);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes || a.reason.localeCompare(b.reason));
}
