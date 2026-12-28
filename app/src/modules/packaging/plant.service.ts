/** S-60: Laminators plant config view + packaging overview (machines, stage flow, output). */
import { getDb } from '@/store/db';
import { activePlant } from '@/store/session';
import { getStock } from '@/lib/stock';
import { addDays, istDate, shiftFor, today } from '@/lib/time';
import { listStages } from '@/modules/masters/masters.service';
import type { ItemCategory, PlantCode, StageConfig } from '@/types';

export interface StageView extends StageConfig {
  inputCategories: ItemCategory[];
  outputCategories: ItemCategory[];
  inputNames: string[];
  outputNames: string[];
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Stage config of a plant in process order, with item categories / names resolved (TC-S60-01). */
export function stageConfig(plant: PlantCode = activePlant()): StageView[] {
  const items = getDb().items;
  return listStages(plant).map((s) => ({
    ...s,
    inputCategories: uniq(s.inputs.map((x) => items[x.itemId]?.category).filter(Boolean) as ItemCategory[]),
    outputCategories: uniq(s.outputs.map((x) => items[x.itemId]?.category).filter(Boolean) as ItemCategory[]),
    inputNames: s.inputs.map((x) => items[x.itemId]?.name ?? x.itemId),
    outputNames: s.outputs.map((x) => items[x.itemId]?.name ?? x.itemId),
  }));
}

export interface OverviewStage {
  id: string;
  name: string;
  order: number;
  optional: boolean;
  machines: number;
  running: number;
  breakdown: number;
  inputNames: string[];
  outputNames: string[];
  /** Output of the latest logged production day (kg). */
  outputKg: number;
  logs: number;
  avgYield: number | null;
}

export interface PlantOverview {
  plant: PlantCode;
  /** The production day the "today" figures refer to (today, or the last logged day). */
  day: string;
  isToday: boolean;
  shift: string;
  machineCount: number;
  running: number;
  breakdown: number;
  idle: number;
  stages: OverviewStage[];
  /** Last 14 production days: output per stage id (kg). */
  trend: ({ date: string } & Record<string, number | string>)[];
  rmStockKg: number;
  wipKg: number;
  fgBags: number;
  inwardToday: number;
  openPos: number;
  openPros: number;
  pendingRmQc: number;
}

/** PLM landing data (S-60 AC4). Everything is scoped to the active plant. */
export function plantOverview(): PlantOverview {
  const plant = activePlant();
  const db = getDb();
  const { shift, shiftDate } = shiftFor(new Date());
  const stages = stageConfig(plant);
  const machines = Object.values(db.machines).filter((m) => m.plant === plant);
  const logs = Object.values(db.shiftLogs).filter((l) => l.plant === plant);
  const days = uniq(logs.map((l) => l.date)).sort();
  const hasToday = logs.some((l) => l.date === shiftDate);
  const day = hasToday ? shiftDate : (days[days.length - 1] ?? shiftDate);

  const ov: OverviewStage[] = stages.map((s) => {
    const ms = machines.filter((m) => m.stage === s.id);
    const dayLogs = logs.filter((l) => l.stage === s.id && l.date === day);
    return {
      id: s.id, name: s.name, order: s.order, optional: !!s.optional, machines: ms.length,
      running: ms.filter((m) => m.status === 'RUNNING').length, breakdown: ms.filter((m) => m.status === 'BREAKDOWN').length,
      inputNames: s.inputNames, outputNames: s.outputNames,
      outputKg: Math.round(dayLogs.reduce((a, l) => a + l.output.kg, 0)), logs: dayLogs.length,
      avgYield: dayLogs.length ? Math.round((dayLogs.reduce((a, l) => a + l.yieldPct, 0) / dayLogs.length) * 10) / 10 : null,
    };
  });

  const trend: PlantOverview['trend'] = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(day, -i);
    const row: { date: string } & Record<string, number | string> = { date: d };
    for (const s of stages) row[s.id] = Math.round(logs.filter((l) => l.date === d && l.stage === s.id).reduce((a, l) => a + l.output.kg, 0));
    trend.push(row);
  }

  const zone = (c: string) => `${plant}-${c}`;
  const items = Object.values(db.items).filter((i) => i.plant === plant);
  const sumZone = (z: string, filter: (cat: ItemCategory, uom: string) => boolean) =>
    Math.round(items.filter((i) => filter(i.category, i.uom)).reduce((a, i) => a + getStock({ plant, itemId: i.id, zoneId: zone(z) }), 0));

  return {
    plant, day, isToday: day === shiftDate, shift, machineCount: machines.length,
    running: machines.filter((m) => m.status === 'RUNNING').length,
    breakdown: machines.filter((m) => m.status === 'BREAKDOWN').length,
    idle: machines.filter((m) => m.status === 'IDLE').length,
    stages: ov, trend,
    rmStockKg: sumZone('RM_STORE', (c, u) => c === 'RM' && u === 'kg'),
    wipKg: sumZone('WIP', (c, u) => c === 'WIP' && u === 'kg'),
    fgBags: sumZone('FG_GODOWN', (c, u) => c === 'FG' && u === 'nos'),
    inwardToday: Object.values(db.gatePasses).filter((g) => g.plant === plant && g.type === 'INWARD' && istDate(g.inAt ?? g.createdAt) === today()).length,
    openPos: Object.values(db.purchaseOrders).filter((p) => p.plant === plant && !p.postFacto && p.status !== 'CLOSED').length,
    openPros: Object.values(db.productionOrders).filter((p) => p.plant === plant && p.status !== 'COMPLETED').length,
    pendingRmQc: Object.values(db.grns).filter((g) => g.plant === plant && g.qcStatus === 'PENDING').length,
  };
}
