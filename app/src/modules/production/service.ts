/**
 * Production service (S-20 … S-25). Sync business logic over the store; `api.ts` wraps it.
 * Stock changes ONLY through lib/stock (postStockMovement / consumeFifo).
 */
import { getDb, newId, transact } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { consumeFifo, getStock, listMovements, postStockMovement } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { nowIso, shiftFor } from '@/lib/time';
import { rolePerson } from '@/app/roles';
import { getSettings, getStage, listStages } from '@/modules/masters/masters.service';
import type {
  DowntimeReason, DowntimeRow, Lot, Machine, MachineStatus, QcStatus, ShiftCode, ShiftLog, StageConfig, StockMovement, WasteLine,
} from '@/types';
import { totalDowntime, unaccounted, validateDowntime, validateQuantities, validateTarget, yieldBand, yieldPct, type YieldBand } from './logic';
import { DuplicateShiftLogError, ShiftLogLockedError } from './errors';

const SHIFT_ORDER: Record<ShiftCode, number> = { A: 0, B: 1, C: 2 };
const zid = (plant: string, code: string) => `${plant}-${code}`;

// ───────────────────────────── Machines (S-20) ─────────────────────────────

export interface MachineRow extends Machine {
  stageName: string;
  stageOrder: number;
}

/** Machines of the active plant, in process (stage) order then code. */
export function listMachines(f: { stage?: string } = {}): MachineRow[] {
  const plant = activePlant();
  const stages = new Map(listStages(plant).map((s) => [s.id, s]));
  return Object.values(getDb().machines)
    .filter((m) => m.plant === plant && (!f.stage || m.stage === f.stage))
    .map((m) => ({ ...m, stageName: stages.get(m.stage)?.name ?? m.stage, stageOrder: stages.get(m.stage)?.order ?? 99 }))
    .sort((a, b) => a.stageOrder - b.stageOrder || a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export function getMachine(id: string): Machine {
  const m = getDb().machines[id];
  if (!m || m.plant !== activePlant()) throw new NotFoundError(`Machine ${id} not found`);
  return m;
}

export const MACHINE_STATUSES: MachineStatus[] = ['RUNNING', 'IDLE', 'BREAKDOWN'];

/** PH only: target yield (0–100, 1 decimal) and status (S-20 AC3). */
export function updateMachine(id: string, patch: { targetYield?: number; status?: MachineStatus }): Machine {
  requireRole('PH');
  if (patch.targetYield !== undefined) validateTarget(patch.targetYield);
  if (patch.status !== undefined && !MACHINE_STATUSES.includes(patch.status)) throw new ValidationError('Unknown machine status');
  return transact((db) => {
    const m = getMachine(id);
    const next = { ...m, ...(patch.targetYield !== undefined && { targetYield: patch.targetYield }), ...(patch.status && { status: patch.status }) };
    db.machines[id] = next;
    return next;
  });
}

// ───────────────────────────── Shift log form (S-21) ─────────────────────────────

export interface StageItemOption {
  key: string; // `${itemId}|${gradeId ?? ''}`
  itemId: string;
  itemName: string;
  gradeId?: string;
  gradeName?: string;
  label: string;
  zoneId: string;
  zoneName: string;
  uom: string;
  /** Available (unblocked) stock in the source zone. Inputs only. */
  available?: number;
}

export interface FormOptions {
  machine: Machine;
  stage: StageConfig;
  inputs: StageItemOption[];
  outputs: StageItemOption[];
  waste: { sellable: { id: string; name: string }[]; reusable: { id: string; name: string }[] };
  unaccountedRemarkPct: number;
}

export const optionKey = (itemId: string, gradeId?: string) => `${itemId}|${gradeId ?? ''}`;

function stageItemOptions(plant: string, ios: StageConfig['inputs'], withStock: boolean): StageItemOption[] {
  const db = getDb();
  const out: StageItemOption[] = [];
  for (const io of ios) {
    const item = db.items[io.itemId];
    if (!item) continue;
    const zoneId = zid(plant, io.zone);
    const zoneName = db.zones[zoneId]?.name ?? io.zone;
    const grades = Object.values(db.grades).filter((g) => g.itemId === io.itemId).sort((a, b) => a.sort - b.sort);
    const base = { itemId: item.id, itemName: item.name, zoneId, zoneName, uom: item.uom };
    if (grades.length === 0) {
      out.push({ ...base, key: optionKey(item.id), label: item.name, ...(withStock && { available: getStock({ itemId: item.id, zoneId, available: true }) }) });
    } else {
      for (const g of grades) {
        out.push({
          ...base, key: optionKey(item.id, g.id), gradeId: g.id, gradeName: g.name, label: `${item.name} — ${g.name}`,
          ...(withStock && { available: getStock({ itemId: item.id, gradeId: g.id, zoneId, available: true }) }),
        });
      }
    }
  }
  return out;
}

/** Input/output/waste options for a machine, from its stage config (S-21 AC2–4). */
export function formOptions(machineId: string): FormOptions {
  const plant = activePlant();
  const machine = getMachine(machineId);
  const stage = getStage(machine.stage, plant);
  const db = getDb();
  const named = (ids: string[]) => ids.map((id) => ({ id, name: db.items[id]?.name ?? id }));
  return {
    machine, stage,
    inputs: stageItemOptions(plant, stage.inputs, true),
    outputs: stageItemOptions(plant, stage.outputs, false),
    waste: { sellable: named(stage.waste.sellable), reusable: named(stage.waste.reusable) },
    unaccountedRemarkPct: getSettings(plant).unaccountedRemarkPct,
  };
}

// ───────────────────────────── Submit / edit (S-21, S-22) ─────────────────────────────

export interface ShiftLogInput {
  date: string;
  shift: ShiftCode;
  machineId: string;
  input: { itemId: string; gradeId?: string; kg: number; lotId?: string };
  output: { itemId: string; gradeId?: string; kg: number; pieces?: number };
  waste: WasteLine[];
  downtime: DowntimeRow[];
  remark?: string;
  productionOrderId?: string;
}

const wasteTotal = (w: WasteLine[]) => w.reduce((s, x) => s + (x.kg || 0), 0);

interface Prepared {
  machine: Machine;
  stage: StageConfig;
  inZoneId: string;
  outZoneId: string;
  yieldPct: number;
  unaccountedKg: number;
  waste: WasteLine[];
  downtime: DowntimeRow[];
}

function prepare(input: ShiftLogInput, selfId?: string): Prepared {
  const plant = activePlant();
  const db = getDb();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '')) throw new ValidationError('Pick the shift date');
  if (!['A', 'B', 'C'].includes(input.shift)) throw new ValidationError('Pick the shift (A, B or C)');
  const machine = db.machines[input.machineId];
  if (!machine || machine.plant !== plant) throw new ValidationError('Pick a machine of this plant');
  const stage = getStage(machine.stage, plant);

  const inIo = stage.inputs.find((x) => x.itemId === input.input?.itemId);
  if (!inIo) throw new ValidationError(`${db.items[input.input?.itemId]?.name ?? 'This item'} is not an input of ${stage.name}`);
  const outIo = stage.outputs.find((x) => x.itemId === input.output?.itemId);
  if (!outIo) throw new ValidationError(`${db.items[input.output?.itemId]?.name ?? 'This item'} is not an output of ${stage.name}`);
  for (const [itemId, gradeId] of [[input.input.itemId, input.input.gradeId], [input.output.itemId, input.output.gradeId]] as const) {
    if (gradeId && db.grades[gradeId]?.itemId !== itemId) throw new ValidationError('The grade does not belong to the chosen item');
  }

  const waste = (input.waste ?? []).filter((w) => w && (w.kg || w.itemId));
  for (const w of waste) {
    if (!(w.kg > 0)) throw new ValidationError('Each waste line needs a kg value more than 0');
    if (w.type === 'SELLABLE' && !stage.waste.sellable.includes(w.itemId ?? '')) throw new ValidationError('Pick a sellable scrap item for the waste line');
    if (w.type === 'REUSABLE' && !stage.waste.reusable.includes(w.itemId ?? '')) throw new ValidationError('Pick a reusable item for the waste line');
    if (!['SELLABLE', 'REUSABLE', 'DISPOSAL'].includes(w.type)) throw new ValidationError('Unknown waste type');
  }
  const wKg = wasteTotal(waste);
  validateQuantities(input.input.kg, input.output.kg, wKg);
  const downtime = (input.downtime ?? []).map((d) => ({ minutes: Number(d.minutes), reason: d.reason as DowntimeReason, ...(d.remark?.trim() && { remark: d.remark.trim() }) }));
  validateDowntime(downtime);
  const u = unaccounted(input.input.kg, input.output.kg, wKg, getSettings(plant).unaccountedRemarkPct);
  if (u.remarkRequired && !input.remark?.trim()) throw new ValidationError(`Unaccounted loss is ${u.pct}% — add a remark`);

  const dup = Object.values(db.shiftLogs).find((l) => l.plant === plant && l.machineId === machine.id && l.date === input.date && l.shift === input.shift && l.id !== selfId);
  if (dup) throw new DuplicateShiftLogError(`${machine.name} is already logged for ${input.date}, shift ${input.shift}`);

  return {
    machine, stage, inZoneId: zid(plant, inIo.zone), outZoneId: zid(plant, outIo.zone),
    yieldPct: yieldPct(input.output.kg, input.input.kg), unaccountedKg: u.kg, waste, downtime,
  };
}

/** Output qty in the item's base uom (bags are counted in nos). */
function outputQty(itemId: string, kg: number, pieces?: number): { qty: number; uom: string } {
  const item = getDb().items[itemId];
  if (item.uom === 'kg') return { qty: kg, uom: 'kg' };
  return { qty: pieces && pieces > 0 ? pieces : Math.round(kg / (item.kgPerUnit || 1)), uom: item.uom };
}

function postLogStock(log: ShiftLog, p: Prepared, lotId: string): void {
  const plant = log.plant;
  const ref = { refType: 'SHIFT_LOG' as const, refId: log.id, plant };
  consumeFifo({ ...ref, itemId: log.input.itemId, gradeId: log.input.gradeId, zoneId: p.inZoneId, lotId: log.input.lotId, qty: log.input.kg, uom: 'kg' });
  const o = outputQty(log.output.itemId, log.output.kg, log.output.pieces);
  postStockMovement({ ...ref, itemId: log.output.itemId, gradeId: log.output.gradeId, zoneId: p.outZoneId, lotId, qty: o.qty, uom: o.uom });
  for (const w of log.waste) {
    if (w.type === 'DISPOSAL' || !w.itemId) continue;
    postStockMovement({ ...ref, itemId: w.itemId, zoneId: zid(plant, w.type === 'SELLABLE' ? 'SCRAP_YARD' : 'WIP'), qty: w.kg, uom: 'kg' });
  }
}

function buildLog(input: ShiftLogInput, p: Prepared, base: Partial<ShiftLog>): ShiftLog {
  const log: ShiftLog = {
    id: base.id!, plant: activePlant(), date: input.date, shift: input.shift, machineId: p.machine.id, stage: p.stage.id,
    input: { itemId: input.input.itemId, gradeId: input.input.gradeId, zoneId: p.inZoneId, kg: input.input.kg, lotId: input.input.lotId },
    output: { itemId: input.output.itemId, gradeId: input.output.gradeId, kg: input.output.kg, pieces: input.output.pieces },
    waste: p.waste.map((w) => ({ type: w.type, kg: w.kg, ...(w.type !== 'DISPOSAL' && w.itemId && { itemId: w.itemId }) })),
    downtime: p.downtime, yieldPct: p.yieldPct, unaccountedKg: p.unaccountedKg,
    remark: input.remark?.trim() || undefined, supervisor: base.supervisor ?? rolePerson(currentRole()),
    lotId: base.lotId, productionOrderId: input.productionOrderId, createdAt: base.createdAt ?? nowIso(),
  };
  return JSON.parse(JSON.stringify(log)) as ShiftLog; // drop undefined keys
}

/** S-21 AC6: validate, post stock (input FIFO out, output lot in, waste) and store the log. Atomic. */
export function submitShiftLog(input: ShiftLogInput): ShiftLog {
  requireRole('SS', 'PH');
  return transact((db) => {
    const p = prepare(input);
    const plant = activePlant();
    const id = newId('sl');
    const lotId = newId('lot');
    const now = nowIso();
    const out = outputQty(input.output.itemId, input.output.kg, input.output.pieces);
    const lot: Lot = {
      id: lotId, plant, lotNo: docNumber.next(plant, 'LOT', new Date(now)), itemId: input.output.itemId, gradeId: input.output.gradeId,
      qty: out.qty, zoneId: p.outZoneId, source: 'SHIFT_LOG', sourceId: id, machineId: p.machine.id, shiftDate: input.date, shift: input.shift,
      producedAt: now, qcStatus: 'PENDING', blocked: false, qcHistory: [],
    };
    db.lots[lotId] = JSON.parse(JSON.stringify(lot));
    const log = buildLog(input, p, { id, lotId, createdAt: now });
    db.shiftLogs[id] = log;
    postLogStock(log, p, lotId);
    emit('shiftLog.posted', { shiftLogId: id, ...(log.productionOrderId && { productionOrderId: log.productionOrderId }) });
    return log;
  });
}

/** Net stock effect of a log's own movements, per ledger bucket. */
function netBuckets(logId: string): StockMovement[] {
  const map = new Map<string, StockMovement>();
  for (const m of listMovements().filter((x) => x.refType === 'SHIFT_LOG' && x.refId === logId)) {
    const k = [m.itemId, m.gradeId ?? '', m.zoneId, m.lotId ?? ''].join('|');
    const cur = map.get(k);
    if (cur) cur.qty = Math.round((cur.qty + m.qty) * 1000) / 1000;
    else map.set(k, { ...m });
  }
  return [...map.values()].filter((m) => m.qty !== 0);
}

/** S-21 AC7: edit while the lot is QC-pending. Old movements are reversed, new ones posted. */
export function updateShiftLog(id: string, input: ShiftLogInput): ShiftLog {
  requireRole('SS', 'PH');
  return transact((db) => {
    const old = getShiftLog(id);
    const lot = old.lotId ? db.lots[old.lotId] : undefined;
    if (lot && lot.qcStatus !== 'PENDING') throw new ShiftLogLockedError(`Lot ${lot.lotNo} is already ${lot.qcStatus.toLowerCase()} by QC — the log is locked`);
    const p = prepare(input, id);
    // Let listeners (packaging FG reservations) release first, then reverse: outputs first (take back), then inputs (return).
    emit('shiftLog.reversed', { shiftLogId: id });
    const net = netBuckets(id).sort((a, b) => b.qty - a.qty);
    for (const m of net) postStockMovement({ plant: m.plant, itemId: m.itemId, gradeId: m.gradeId, zoneId: m.zoneId, lotId: m.lotId, qty: -m.qty, uom: m.uom, refType: 'SHIFT_LOG', refId: id });
    const log = buildLog(input, p, { id, lotId: old.lotId, createdAt: old.createdAt, supervisor: old.supervisor });
    db.shiftLogs[id] = log;
    if (lot && old.lotId) {
      const out = outputQty(input.output.itemId, input.output.kg, input.output.pieces);
      db.lots[old.lotId] = { ...db.lots[old.lotId], itemId: input.output.itemId, gradeId: input.output.gradeId, qty: out.qty, zoneId: p.outZoneId, machineId: p.machine.id, shiftDate: input.date, shift: input.shift };
      if (!input.output.gradeId) delete db.lots[old.lotId].gradeId;
    }
    postLogStock(log, p, old.lotId!);
    emit('shiftLog.posted', { shiftLogId: id, ...(log.productionOrderId && { productionOrderId: log.productionOrderId }) });
    return log;
  });
}

export function getShiftLog(id: string): ShiftLog {
  const l = getDb().shiftLogs[id];
  if (!l || l.plant !== activePlant()) throw new NotFoundError(`Shift log ${id} not found`);
  return l;
}

// ───────────────────────────── Lists (S-23) ─────────────────────────────

export interface ShiftLogFilter {
  from?: string;
  to?: string;
  shift?: ShiftCode;
  stage?: string;
  machineId?: string;
  belowTarget?: boolean;
}

export interface ShiftLogRow extends ShiftLog {
  machineName: string;
  machineCode: string;
  stageName: string;
  targetYield: number;
  band: YieldBand;
  wasteKg: number;
  downtimeMin: number;
  lotNo?: string;
  lotQc?: QcStatus;
}

const compareLogs = (a: ShiftLog, b: ShiftLog) =>
  b.date.localeCompare(a.date) || SHIFT_ORDER[b.shift] - SHIFT_ORDER[a.shift] || a.machineId.localeCompare(b.machineId, undefined, { numeric: true });

function toRow(l: ShiftLog): ShiftLogRow {
  const db = getDb();
  const m = db.machines[l.machineId];
  const target = m?.targetYield ?? 0;
  const lot = l.lotId ? db.lots[l.lotId] : undefined;
  return {
    ...l, machineName: m?.name ?? l.machineId, machineCode: m?.code ?? l.machineId,
    stageName: db.stages[`${l.plant}-${l.stage}`]?.name ?? l.stage, targetYield: target, band: yieldBand(l.yieldPct, target),
    wasteKg: wasteTotal(l.waste), downtimeMin: totalDowntime(l.downtime), lotNo: lot?.lotNo, lotQc: lot?.qcStatus,
  };
}

/** Shift logs of the active plant, newest first (S-23 AC1–2). */
export function listShiftLogs(f: ShiftLogFilter = {}): ShiftLogRow[] {
  const plant = activePlant();
  return Object.values(getDb().shiftLogs)
    .filter((l) => l.plant === plant && (!f.from || l.date >= f.from) && (!f.to || l.date <= f.to) && (!f.shift || l.shift === f.shift)
      && (!f.stage || l.stage === f.stage) && (!f.machineId || l.machineId === f.machineId))
    .sort(compareLogs)
    .map(toRow)
    .filter((r) => !f.belowTarget || r.yieldPct < r.targetYield);
}

export interface MovementRow extends StockMovement {
  itemName: string;
  gradeName?: string;
  zoneName: string;
  lotNo?: string;
}

function movementRows(ms: StockMovement[]): MovementRow[] {
  const db = getDb();
  return ms.map((m) => ({
    ...m, itemName: db.items[m.itemId]?.name ?? m.itemId, gradeName: m.gradeId ? db.grades[m.gradeId]?.name : undefined,
    zoneName: db.zones[m.zoneId]?.name ?? m.zoneId, lotNo: m.lotId ? db.lots[m.lotId]?.lotNo : undefined,
  }));
}

export interface ShiftLogDetail {
  log: ShiftLogRow;
  movements: MovementRow[];
  lot?: Lot;
  inputLabel: string;
  outputLabel: string;
  wasteLabels: string[];
  editable: boolean;
}

const label = (itemId: string, gradeId?: string) => {
  const db = getDb();
  const i = db.items[itemId]?.name ?? itemId;
  const g = gradeId ? db.grades[gradeId]?.name : undefined;
  return g ? `${i} — ${g}` : i;
};

/** Read-only detail with linked stock movements and lot (S-23 AC3). */
export function shiftLogDetail(id: string): ShiftLogDetail {
  const log = getShiftLog(id);
  const lot = log.lotId ? getDb().lots[log.lotId] : undefined;
  return {
    log: toRow(log),
    movements: movementRows(listMovements().filter((m) => m.refType === 'SHIFT_LOG' && m.refId === id)),
    lot, inputLabel: label(log.input.itemId, log.input.gradeId), outputLabel: label(log.output.itemId, log.output.gradeId),
    wasteLabels: log.waste.map((w) => (w.itemId ? getDb().items[w.itemId]?.name ?? w.itemId : 'Disposal')),
    editable: !log.seeded && (!lot || lot.qcStatus === 'PENDING'),
  };
}

export interface DowntimeEntry {
  logId: string;
  date: string;
  shift: ShiftCode;
  machineId: string;
  machineName: string;
  stage: string;
  minutes: number;
  reason: DowntimeReason;
  remark?: string;
}

/** Stored downtime rows (S-22 AC3) — for S-53 / S-A3. */
export function listDowntime(f: { from?: string; to?: string; machineId?: string; stage?: string } = {}): DowntimeEntry[] {
  const db = getDb();
  return listShiftLogs({ from: f.from, to: f.to, machineId: f.machineId, stage: f.stage })
    .slice()
    .reverse()
    .flatMap((l) => l.downtime.map((d) => ({
      logId: l.id, date: l.date, shift: l.shift, machineId: l.machineId, machineName: db.machines[l.machineId]?.name ?? l.machineId,
      stage: l.stage, minutes: d.minutes, reason: d.reason, ...(d.remark && { remark: d.remark }),
    })));
}

// ───────────────────────────── Lots (S-24) ─────────────────────────────

export interface LotRow extends Lot {
  itemName: string;
  gradeName?: string;
  machineName?: string;
  zoneName: string;
  remaining: number;
  uom: string;
  category: string;
}

export function getLot(id: string): Lot {
  const l = getDb().lots[id];
  if (!l || l.plant !== activePlant()) throw new NotFoundError(`Lot ${id} not found`);
  return l;
}

/** Stock still in the lot across all zones (TC-S24-02). */
export function lotRemaining(id: string): number {
  const l = getLot(id);
  return getStock({ plant: l.plant, lotId: id });
}

function lotRow(l: Lot): LotRow {
  const db = getDb();
  const item = db.items[l.itemId];
  return {
    ...l, itemName: item?.name ?? l.itemId, gradeName: l.gradeId ? db.grades[l.gradeId]?.name : undefined,
    machineName: l.machineId ? db.machines[l.machineId]?.name : undefined, zoneName: db.zones[l.zoneId]?.name ?? l.zoneId,
    remaining: getStock({ plant: l.plant, lotId: l.id }), uom: item?.uom ?? 'kg', category: item?.category ?? '',
  };
}

/** Lots of the active plant, newest first (S-24 AC1). */
export function listLots(f: { qcStatus?: QcStatus | QcStatus[]; itemId?: string; zoneId?: string } = {}): LotRow[] {
  const plant = activePlant();
  const st = f.qcStatus ? ([] as QcStatus[]).concat(f.qcStatus) : undefined;
  return Object.values(getDb().lots)
    .filter((l) => l.plant === plant && (!st || st.includes(l.qcStatus)) && (!f.itemId || l.itemId === f.itemId) && (!f.zoneId || l.zoneId === f.zoneId))
    .sort((a, b) => b.producedAt.localeCompare(a.producedAt) || b.lotNo.localeCompare(a.lotNo))
    .map(lotRow);
}

export interface LotDetail {
  lot: LotRow;
  log?: ShiftLogRow;
  movements: MovementRow[];
  history: Lot['qcHistory'];
}

/** Lot origin, QC history (newest first) and movements (S-24 AC2). */
export function lotDetail(id: string): LotDetail {
  const lot = getLot(id);
  const log = lot.source === 'SHIFT_LOG' ? getDb().shiftLogs[lot.sourceId] : undefined;
  return {
    lot: lotRow(lot), log: log ? toRow(log) : undefined,
    movements: movementRows(listMovements({ plant: lot.plant, lotId: id })).reverse(),
    history: [...lot.qcHistory].reverse(),
  };
}

// ───────────────────────────── Line board (S-25) ─────────────────────────────

export interface BoardTile {
  machine: Machine;
  current?: ShiftLogRow;
  latestLogId?: string;
  latest?: { date: string; shift: ShiftCode; yieldPct: number; band: YieldBand };
}

export interface LineBoard {
  shift: ShiftCode;
  shiftDate: string;
  stages: { id: string; name: string; order: number; tiles: BoardTile[] }[];
  summary: { running: number; idle: number; breakdown: number; logged: number; total: number; outputKg: number; avgYield: number | null };
}

/** Every machine's state this shift, grouped by stage (S-25 AC1). */
export function lineBoard(): LineBoard {
  const plant = activePlant();
  const { shift, shiftDate } = shiftFor(new Date());
  const latestBy = new Map<string, ShiftLog>();
  const currentBy = new Map<string, ShiftLog>();
  for (const l of Object.values(getDb().shiftLogs)) {
    if (l.plant !== plant) continue;
    const prev = latestBy.get(l.machineId);
    if (!prev || compareLogs(l, prev) < 0) latestBy.set(l.machineId, l);
    if (l.date === shiftDate && l.shift === shift) currentBy.set(l.machineId, l);
  }
  const machines = listMachines();
  const stages = listStages(plant).map((s) => ({
    id: s.id, name: s.name, order: s.order,
    tiles: machines.filter((m) => m.stage === s.id).map((m): BoardTile => {
      const cur = currentBy.get(m.id);
      const lat = latestBy.get(m.id);
      return {
        machine: m, current: cur ? toRow(cur) : undefined, latestLogId: lat?.id,
        latest: lat ? { date: lat.date, shift: lat.shift, yieldPct: lat.yieldPct, band: yieldBand(lat.yieldPct, m.targetYield) } : undefined,
      };
    }),
  })).filter((s) => s.tiles.length > 0);
  const cur = [...currentBy.values()];
  return {
    shift, shiftDate, stages,
    summary: {
      running: machines.filter((m) => m.status === 'RUNNING').length, idle: machines.filter((m) => m.status === 'IDLE').length,
      breakdown: machines.filter((m) => m.status === 'BREAKDOWN').length, logged: cur.length, total: machines.length,
      outputKg: cur.reduce((s, l) => s + l.output.kg, 0),
      avgYield: cur.length ? Math.round((cur.reduce((s, l) => s + l.yieldPct, 0) / cur.length) * 10) / 10 : null,
    },
  };
}
