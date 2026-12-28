/**
 * Dashboard service (S-50 … S-55): read-only aggregations over the store for the active plant.
 * Reads production data straight from the store (no dependency on other lanes' internals);
 * gate passes / scrap receipts are read defensively — a missing collection counts as zero.
 */
import { getDb } from '@/store/db';
import { activePlant } from '@/store/session';
import { listStages } from '@/modules/masters/masters.service';
import { minutesBetween, now, shiftFor, today } from '@/lib/time';
import type { GatePass, PlantCode, ScrapReceipt, ShiftLog } from '@/types';
import {
  chainTarget, dailyYieldSeries, delta, downtimeByReason, kpis, lineRows, logsInPeriod, periodRange, previousPeriod, stageChain, worstStage,
  type ChainNode, type DailySeries, type Kpis, type LineRow, type MachineMeta, type Period, type PeriodKind, type ReasonTotal, type StageMeta,
} from './logic';

export type PeriodChoice = PeriodKind | 'AUTO';

export interface PlantTargets {
  yieldPct: number | null;
  processLossPct: number;
}

/** Default process-loss ceilings (% of input). Override per plant in kv `dashboard:targets:<plant>`. */
const DEFAULT_LOSS_TARGET: Record<PlantCode, number> = { PLX: 12, PLM: 2 };

const plantLogs = (): ShiftLog[] => {
  const plant = activePlant();
  return Object.values(getDb().shiftLogs ?? {}).filter((l) => l.plant === plant);
};

const stageMeta = (): (StageMeta & { optional?: boolean })[] =>
  listStages(activePlant()).map((s) => ({ id: s.id, name: s.name, order: s.order, isFirst: s.isFirst, isFinal: s.isFinal, optional: s.optional }));

const machineMeta = (): MachineMeta[] => {
  const plant = activePlant();
  const order = new Map(stageMeta().map((s) => [s.id, s.order]));
  return Object.values(getDb().machines)
    .filter((m) => m.plant === plant)
    .sort((a, b) => (order.get(a.stage) ?? 99) - (order.get(b.stage) ?? 99) || a.code.localeCompare(b.code, undefined, { numeric: true }))
    .map((m) => ({ id: m.id, name: m.name, stage: m.stage, targetYield: m.targetYield, code: m.code }));
};

/** Average machine target per stage. */
export function stageTargets(): Record<string, number> {
  const acc: Record<string, { s: number; n: number }> = {};
  for (const m of machineMeta()) {
    acc[m.stage] ??= { s: 0, n: 0 };
    acc[m.stage].s += m.targetYield;
    acc[m.stage].n += 1;
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, Math.round((v.s / v.n) * 10) / 10]));
}

export function plantTargets(): PlantTargets {
  const plant = activePlant();
  const o = (getDb().kv[`dashboard:targets:${plant}`] ?? {}) as Partial<PlantTargets>;
  return {
    yieldPct: typeof o.yieldPct === 'number' ? o.yieldPct : chainTarget(stageMeta(), stageTargets()),
    processLossPct: typeof o.processLossPct === 'number' ? o.processLossPct : DEFAULT_LOSS_TARGET[plant],
  };
}

/** AUTO = today, or month-to-date while nothing has been logged today yet. */
export function resolvePeriod(choice: PeriodChoice = 'AUTO'): { period: Period; auto: boolean } {
  if (choice !== 'AUTO') return { period: periodRange(choice, now()), auto: false };
  const t = periodRange('TODAY', now());
  const has = logsInPeriod(plantLogs(), t).length > 0;
  return { period: has ? t : periodRange('MTD', now()), auto: !has };
}

// ───────────────────────────── S-50 ─────────────────────────────

export interface KpiDeltas {
  inputMt: number | null;
  outputMt: number | null;
  yieldPct: number | null;
  processLossPct: number | null;
  scrapMt: number | null;
}

export interface KpiSummary {
  period: Period;
  previous: Period;
  /** True when AUTO fell back to MTD because today has no logs yet. */
  fellBack: boolean;
  current: Kpis;
  prev: Kpis;
  deltas: KpiDeltas;
  targets: PlantTargets;
  firstStage: string | null;
  finalStages: string[];
}

export function kpiSummary(choice: PeriodChoice = 'AUTO'): KpiSummary {
  const { period, auto } = resolvePeriod(choice);
  const previous = previousPeriod(period);
  const logs = plantLogs();
  const stages = stageMeta();
  const current = kpis(logsInPeriod(logs, period), stages);
  const prev = kpis(logsInPeriod(logs, previous), stages);
  return {
    period, previous, fellBack: auto, current, prev, targets: plantTargets(),
    deltas: {
      inputMt: delta(current.inputMt, prev.inputMt, 2), outputMt: delta(current.outputMt, prev.outputMt, 2),
      yieldPct: delta(current.yieldPct, prev.yieldPct), processLossPct: delta(current.processLossPct, prev.processLossPct),
      scrapMt: delta(current.scrapMt, prev.scrapMt, 2),
    },
    firstStage: stages.find((s) => s.isFirst)?.name ?? null,
    finalStages: stages.filter((s) => s.isFinal).map((s) => s.name),
  };
}

// ───────────────────────────── S-51 ─────────────────────────────

export interface ChainNodeView extends ChainNode {
  target: number | null;
  gap: number | null;
}

export interface ChainSummary {
  period: Period;
  fellBack: boolean;
  nodes: ChainNodeView[];
  worst: string | null;
}

export function chainSummary(choice: PeriodChoice = 'AUTO'): ChainSummary {
  const { period, auto } = resolvePeriod(choice);
  const nodes = stageChain(logsInPeriod(plantLogs(), period), stageMeta());
  const targets = stageTargets();
  const w = worstStage(nodes, targets);
  return {
    period, fellBack: auto, worst: w.worst,
    nodes: nodes.map((n) => {
      const ts = n.stageIds.map((id) => targets[id]).filter((t): t is number => typeof t === 'number');
      return { ...n, target: n.key === 'INPUT' || !ts.length ? null : Math.round((ts.reduce((s, t) => s + t, 0) / ts.length) * 10) / 10, gap: w.gaps[n.key] ?? null };
    }),
  };
}

// ───────────────────────────── S-52 ─────────────────────────────

export interface TrendSummary extends DailySeries {
  stage: string;
  stages: { id: string; name: string }[];
  /** Stage target (average of its machines). */
  target: number | null;
}

/** Stages that have machines, in process order. Default stage: Hot Wash if present, else the first. */
export function trendSummary(stage?: string, days = 30): TrendSummary {
  const machines = machineMeta();
  const withMachines = new Set(machines.map((m) => m.stage));
  const stages = stageMeta().filter((s) => withMachines.has(s.id)).sort((a, b) => a.order - b.order).map((s) => ({ id: s.id, name: s.name }));
  const chosen = stage && stages.some((s) => s.id === stage) ? stage : (stages.find((s) => s.id === 'HOT_WASH') ?? stages[0])?.id ?? '';
  const s = dailyYieldSeries(plantLogs(), machines, chosen, days, today());
  return { ...s, stage: chosen, stages, target: stageTargets()[chosen] ?? null };
}

// ───────────────────────────── S-53 ─────────────────────────────

export interface LinesSummary {
  shift: string;
  shiftDate: string;
  rows: LineRow[];
  logged: number;
}

export function linesSummary(): LinesSummary {
  const { shift, shiftDate } = shiftFor(now());
  const rows = lineRows(plantLogs(), machineMeta(), stageMeta(), shiftDate, shift);
  return { shift, shiftDate, rows, logged: rows.filter((r) => r.logged).length };
}

// ───────────────────────────── S-55 ─────────────────────────────

export interface DowntimeSummary {
  rows: ReasonTotal[];
  totalMin: number;
  stages: { id: string; name: string }[];
  stage: string | null;
}

export function downtimeSummary(stage?: string): DowntimeSummary {
  const entries = plantLogs().flatMap((l) => l.downtime.map((d) => ({ date: l.date, stage: l.stage, minutes: d.minutes, reason: d.reason })));
  const rows = downtimeByReason(entries, today(), 7, stage || undefined);
  const withMachines = new Set(machineMeta().map((m) => m.stage));
  return {
    rows, totalMin: rows.reduce((s, r) => s + r.minutes, 0), stage: stage || null,
    stages: stageMeta().filter((s) => withMachines.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
  };
}

// ───────────────────────────── S-54 (trucks) ─────────────────────────────

export interface TruckInside {
  vehicleNo: string;
  inAt: string;
  minutes: number;
  ref?: string;
}

export interface TrucksSummary {
  count: number;
  oldest: TruckInside | null;
  trucks: TruckInside[];
  /** Scrap receipts still in progress (not yet approved / rejected). */
  pendingReceipts: number;
}

const RECEIPT_INSIDE = new Set(['AT_GATE', 'WEIGHED_GROSS', 'UNLOADED']);
const RECEIPT_DONE = new Set(['APPROVED', 'BILLED', 'PAID', 'REJECTED']);

export function trucksSummary(): TrucksSummary {
  const plant = activePlant();
  const db = getDb() as unknown as { gatePasses?: Record<string, GatePass>; scrapReceipts?: Record<string, ScrapReceipt> };
  const passes = Object.values(db.gatePasses ?? {}).filter((g) => g && g.plant === plant);
  const receipts = Object.values(db.scrapReceipts ?? {}).filter((r) => r && r.plant === plant);
  const t = now();
  const out = new Map<string, TruckInside>();
  for (const g of passes) {
    if (g.status !== 'INSIDE' || g.type !== 'INWARD') continue;
    const inAt = g.inAt ?? g.createdAt;
    out.set(g.id, { vehicleNo: g.vehicleNo ?? '—', inAt, minutes: minutesBetween(inAt, t), ref: g.passNo });
  }
  for (const r of receipts) {
    if (!RECEIPT_INSIDE.has(r.status) || (r.gatePassId && out.has(r.gatePassId))) continue;
    const gp = r.gatePassId ? db.gatePasses?.[r.gatePassId] : undefined;
    if (gp && gp.status !== 'INSIDE') continue;
    out.set(r.gatePassId || r.id, { vehicleNo: r.vehicleNo, inAt: r.inAt, minutes: minutesBetween(r.inAt, t), ref: r.receiptNo });
  }
  const trucks = [...out.values()].sort((a, b) => a.inAt.localeCompare(b.inAt));
  return { count: trucks.length, oldest: trucks[0] ?? null, trucks, pendingReceipts: receipts.filter((r) => !RECEIPT_DONE.has(r.status)).length };
}
