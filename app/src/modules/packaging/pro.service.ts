/**
 * S-63 MTO production orders (created on `so.confirmed`, advanced by shift logs against the order)
 * and S-64 FG reservation (baled MTO output is reserved for its SO line; free stock stays separate).
 */
import { getDb, newId, transact } from '@/store/db';
import { activePlant } from '@/store/session';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { getStock, postStockMovement, stockBalances } from '@/lib/stock';
import { nowIso } from '@/lib/time';
import type { BagSpec, Item, Party, PROStage, ProductionOrder, ProductionOrderStatus, SalesOrder, ShiftLog } from '@/types';
import { fabricPerBagKg, fabricRequired, materialCheck, PRO_STAGE_FOR, PRO_STAGE_LABEL, proStages, toBales, type MaterialCheck } from './logic';

const EMPTY_SPEC: BagSpec = { widthMm: 0, lengthMm: 0, gsm: 0, colour: '—', laminated: false, printColours: 0, artworkRef: '—' };

// ───────────────────────────── Creation (so.confirmed) ─────────────────────────────

/** TC-S63-01..03: one PRO per made-to-order line of a confirmed SO. Idempotent. Runs inside the SO transaction. */
export function createProductionOrdersFor(soId: string): ProductionOrder[] {
  return transact((db) => {
    const so = db.salesOrders[soId];
    if (!so) return [];
    const created: ProductionOrder[] = [];
    for (const l of so.lines) {
      const item = db.items[l.itemId];
      if (!item?.mto || l.productionOrderId) continue;
      if (Object.values(db.productionOrders).some((p) => p.soLineId === l.id)) continue;
      const pro: ProductionOrder = {
        id: newId('pro'), plant: so.plant, proNo: docNumber.next(so.plant, 'PRO'), soId: so.id, soLineId: l.id, itemId: l.itemId,
        qtyBags: l.qty, bagSpec: { ...EMPTY_SPEC, ...(l.bagSpec ?? {}) }, status: 'PLANNED', progress: {}, createdAt: nowIso(),
      };
      db.productionOrders[pro.id] = pro;
      l.productionOrderId = pro.id;
      created.push(pro);
    }
    return created;
  });
}

// ───────────────────────────── Progress (shiftLog.posted) ─────────────────────────────

const bagsPerKg = (pro: ProductionOrder) => fabricPerBagKg(pro.bagSpec);

/** Bags represented by a log's output (pieces if entered, else kg ÷ kg-per-bag). */
function bagsOf(log: ShiftLog, pro: ProductionOrder, item?: Item): number {
  if (log.output.pieces && log.output.pieces > 0) return log.output.pieces;
  const per = item?.uom === 'nos' && item.kgPerUnit ? item.kgPerUnit : bagsPerKg(pro);
  return per > 0 ? Math.round(log.output.kg / per) : 0;
}

export const logsForPro = (proId: string): ShiftLog[] =>
  Object.values(getDb().shiftLogs).filter((l) => l.productionOrderId === proId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

function progressOf(pro: ProductionOrder): Partial<Record<PROStage, number>> {
  const db = getDb();
  const p: Partial<Record<PROStage, number>> = {};
  let loomKg = 0;
  let fabricIssuedKg = 0;
  for (const l of logsForPro(pro.id)) {
    const st = PRO_STAGE_FOR[l.stage];
    if (!st) continue;
    if (st === 'FABRIC') { loomKg += l.output.kg; continue; }
    if ((st === 'LAMINATION' || st === 'PRINTING') && l.input.itemId === 'FABRIC') fabricIssuedKg += l.input.kg;
    p[st] = (p[st] ?? 0) + bagsOf(l, pro, db.items[l.output.itemId]);
  }
  const fabric = Math.round(Math.max(loomKg, fabricIssuedKg) * 1000) / 1000;
  if (fabric > 0) p.FABRIC = fabric;
  return p;
}

function statusOf(pro: ProductionOrder, progress: Partial<Record<PROStage, number>>): ProductionOrderStatus {
  if ((progress.BALED ?? 0) >= pro.qtyBags) return 'COMPLETED';
  return Object.values(progress).some((v) => (v ?? 0) > 0) ? 'IN_PROGRESS' : 'PLANNED';
}

function syncSalesOrder(pro: ProductionOrder): void {
  const so = getDb().salesOrders[pro.soId];
  if (!so) return;
  const line = so.lines.find((l) => l.id === pro.soLineId);
  if (line) {
    line.producedQty = pro.progress.BALED ?? 0;
    line.status = pro.status === 'COMPLETED' ? 'READY' : 'OPEN';
  }
  const mto = so.lines.filter((l) => l.productionOrderId);
  const allReady = mto.length > 0 && mto.every((l) => l.status === 'READY');
  if (allReady && (so.status === 'CONFIRMED' || so.status === 'IN_PRODUCTION')) so.status = 'READY';
  else if (!allReady && pro.status !== 'PLANNED' && (so.status === 'CONFIRMED' || so.status === 'READY')) so.status = 'IN_PRODUCTION';
}

/** Recompute an order's progress, over-production and status from its shift logs; mirror onto the SO line. */
export function recomputePro(proId: string): ProductionOrder {
  return transact((db) => {
    const pro = db.productionOrders[proId];
    if (!pro) throw new NotFoundError(`Production order ${proId} not found`);
    const progress = progressOf(pro);
    const over: Partial<Record<PROStage, number>> = {};
    for (const st of proStages(pro.bagSpec.laminated)) {
      if (st === 'FABRIC') continue;
      const extra = (progress[st] ?? 0) - pro.qtyBags;
      if (extra > 0) over[st] = extra;
    }
    pro.progress = progress;
    if (Object.keys(over).length) pro.overProduced = over;
    else delete pro.overProduced;
    pro.status = statusOf(pro, progress);
    syncSalesOrder(pro);
    return pro;
  });
}

/** Move a baled MTO log's FG lot from free stock to stock reserved for the SO line (TC-S64-02). */
function reserveOutput(log: ShiftLog, pro: ProductionOrder): void {
  const db = getDb();
  if (!log.lotId) return;
  const lot = db.lots[log.lotId];
  if (!lot) return;
  const item = db.items[lot.itemId];
  const free = getStock({ plant: log.plant, lotId: lot.id, zoneId: lot.zoneId, reservedFor: null });
  const so = db.salesOrders[pro.soId];
  if (free > 0) {
    const ref = { plant: log.plant, itemId: lot.itemId, gradeId: lot.gradeId, zoneId: lot.zoneId, lotId: lot.id, uom: item.uom, refType: 'ADJUSTMENT' as const, refId: log.id, refNo: so?.soNo ?? pro.proNo };
    postStockMovement({ ...ref, qty: -free });
    postStockMovement({ ...ref, qty: free, reservedFor: pro.soLineId });
  }
  transact((d) => { d.lots[lot.id].reservedFor = pro.soLineId; });
}

/** `shiftLog.posted` handler: validate the order link, advance progress, reserve FG. Throws → the log rolls back. */
export function onShiftLogPosted(shiftLogId: string, productionOrderId?: string): void {
  if (!productionOrderId) return;
  transact((db) => {
    const log = db.shiftLogs[shiftLogId];
    const pro = db.productionOrders[productionOrderId];
    if (!log) return;
    if (!pro || pro.plant !== log.plant) throw new ValidationError('The production order was not found in this plant');
    const st = PRO_STAGE_FOR[log.stage];
    if (!st) throw new ValidationError(`A ${db.stages[`${log.plant}-${log.stage}`]?.name ?? log.stage} shift cannot be logged against a production order`);
    if (st === 'LAMINATION' && !pro.bagSpec.laminated) throw new ValidationError(`${pro.proNo} is not laminated — it has no lamination stage`);
    if (st === 'BALED' && log.output.itemId !== pro.itemId) throw new ValidationError(`${pro.proNo} is for ${db.items[pro.itemId]?.name ?? pro.itemId} — bale that item against it`);
    recomputePro(pro.id);
    if (st === 'BALED') reserveOutput(log, pro);
  });
}

// ───────────────────────────── Reads ─────────────────────────────

export interface ProRow extends ProductionOrder {
  soNo: string;
  customerName: string;
  dueDate?: string;
  itemName: string;
  baled: number;
  pct: number;
  currentStage: PROStage | null;
  currentStageLabel: string;
  bales: { bales: number; loose: number };
  fabricKg: number;
}

const perBale = (item?: Item) => item?.bagsPerBale ?? getDb().settings[item?.plant ?? 'PLM']?.defaultBagsPerBale ?? 500;

function fabricNeed(pro: ProductionOrder): number {
  const s = pro.bagSpec;
  return fabricRequired(pro.qtyBags, s.widthMm / 1000, s.lengthMm / 1000, s.gsm);
}

function required(pro: ProductionOrder, st: PROStage): number {
  return st === 'FABRIC' ? fabricNeed(pro) : pro.qtyBags;
}

function proRow(pro: ProductionOrder): ProRow {
  const db = getDb();
  const so: SalesOrder | undefined = db.salesOrders[pro.soId];
  const item = db.items[pro.itemId];
  const baled = pro.progress.BALED ?? 0;
  const current = proStages(pro.bagSpec.laminated).find((st) => (pro.progress[st] ?? 0) < required(pro, st)) ?? null;
  return {
    ...pro, soNo: so?.soNo ?? '—', customerName: (so && db.parties[so.customerId]?.name) || '—', dueDate: so?.dueDate,
    itemName: item?.name ?? pro.itemId, baled, pct: pro.qtyBags ? Math.min(100, Math.round((baled / pro.qtyBags) * 1000) / 10) : 0,
    currentStage: current, currentStageLabel: current ? PRO_STAGE_LABEL[current] : 'Done', bales: toBales(pro.qtyBags, perBale(item)),
    fabricKg: fabricNeed(pro),
  };
}

export function listProductionOrders(f: { status?: ProductionOrderStatus | ProductionOrderStatus[] } = {}): ProRow[] {
  const plant = activePlant();
  const st = f.status ? ([] as ProductionOrderStatus[]).concat(f.status) : undefined;
  return Object.values(getDb().productionOrders)
    .filter((p) => p.plant === plant && (!st || st.includes(p.status)))
    .sort((a, b) => b.proNo.localeCompare(a.proNo))
    .map(proRow);
}

export interface ProStageView {
  stage: PROStage;
  label: string;
  done: number;
  required: number;
  unit: 'kg' | 'bags';
  pct: number;
  over: number;
  complete: boolean;
}

export interface ProLogRow {
  id: string;
  date: string;
  shift: string;
  machineName: string;
  stage: PROStage;
  stageLabel: string;
  outputKg: number;
  bags: number;
  supervisor: string;
}

export interface ProView {
  pro: ProRow;
  item?: Item;
  customer?: Party;
  so?: SalesOrder;
  perBale: number;
  bales: { bales: number; loose: number };
  fabricPerBagKg: number;
  material: MaterialCheck;
  stages: ProStageView[];
  logs: ProLogRow[];
  reservedFg: number;
}

/** Plain (unlaminated, unprinted) fabric available for the material check. */
export const plainFabricStock = (plant = activePlant()): number =>
  getStock({ plant, itemId: 'FABRIC', zoneId: `${plant}-WIP`, available: true, reservedFor: null });

export function getProductionOrderView(id: string): ProView {
  const db = getDb();
  const pro = db.productionOrders[id];
  if (!pro || pro.plant !== activePlant()) throw new NotFoundError(`Production order ${id} not found`);
  const item = db.items[pro.itemId];
  const so = db.salesOrders[pro.soId];
  const stages: ProStageView[] = proStages(pro.bagSpec.laminated).map((st) => {
    const req = required(pro, st);
    const done = pro.progress[st] ?? 0;
    return {
      stage: st, label: PRO_STAGE_LABEL[st], done, required: req, unit: st === 'FABRIC' ? 'kg' : 'bags',
      pct: req > 0 ? Math.min(100, Math.round((done / req) * 1000) / 10) : 0, over: pro.overProduced?.[st] ?? 0, complete: req > 0 && done >= req,
    };
  });
  const logs = logsForPro(pro.id).filter((l) => PRO_STAGE_FOR[l.stage]).map((l): ProLogRow => {
    const st = PRO_STAGE_FOR[l.stage];
    return {
      id: l.id, date: l.date, shift: l.shift, machineName: db.machines[l.machineId]?.name ?? l.machineId, stage: st, stageLabel: PRO_STAGE_LABEL[st],
      outputKg: l.output.kg, bags: st === 'FABRIC' ? 0 : bagsOf(l, pro, db.items[l.output.itemId]), supervisor: l.supervisor,
    };
  }).reverse();
  return {
    pro: proRow(pro), item, customer: so ? db.parties[so.customerId] : undefined, so, perBale: perBale(item), bales: toBales(pro.qtyBags, perBale(item)),
    fabricPerBagKg: Math.round(fabricPerBagKg(pro.bagSpec) * 100000) / 100000,
    material: materialCheck(fabricNeed(pro), plainFabricStock(pro.plant)), stages, logs,
    reservedFg: getStock({ plant: pro.plant, itemId: pro.itemId, zoneId: `${pro.plant}-FG_GODOWN`, reservedFor: pro.soLineId }),
  };
}

export interface ProOption {
  id: string;
  proNo: string;
  label: string;
  stage: PROStage;
  done: number;
  required: number;
}

/** TC-S63-10: open orders a machine's shift can be logged against; [] for stages that cannot carry an order. */
export function openProsForMachine(machineId: string): ProOption[] {
  const db = getDb();
  const m = db.machines[machineId];
  if (!m || m.plant !== activePlant()) return [];
  const st = PRO_STAGE_FOR[m.stage];
  if (!st) return [];
  return listProductionOrders({ status: ['PLANNED', 'IN_PROGRESS'] })
    .filter((p) => st !== 'LAMINATION' || p.bagSpec.laminated)
    .map((p) => ({
      id: p.id, proNo: p.proNo, stage: st, done: p.progress[st] ?? 0, required: required(p, st),
      label: `${p.proNo} · ${p.customerName} · ${p.itemName}`,
    }))
    .reverse();
}

/** TC-S64-04: stock a dispatch for `soLineId` may pick — free FG plus stock reserved for that line only. */
export function pickableStock(itemId: string, soLineId?: string): number {
  const plant = activePlant();
  const zoneId = `${plant}-FG_GODOWN`;
  const free = getStock({ plant, itemId, zoneId, available: true, reservedFor: null });
  const mine = soLineId ? getStock({ plant, itemId, zoneId, available: true, reservedFor: soLineId }) : 0;
  return Math.round((free + mine) * 1000) / 1000;
}

// ───────────────────────────── FG Godown (S-64 AC2) ─────────────────────────────

export interface FgReservation {
  soLineId: string;
  soId?: string;
  soNo: string;
  customerName: string;
  proNo?: string;
  qty: number;
}

export interface FgRow {
  itemId: string;
  itemName: string;
  itemCode: string;
  uom: string;
  perBale?: number;
  mto: boolean;
  free: number;
  reserved: number;
  blocked: number;
  reservations: FgReservation[];
}

export interface FgGodownView {
  rows: FgRow[];
  totals: { free: number; reserved: number; items: number };
}

/** FG Godown split into free (MTS) and reserved (MTO, per SO line) stock. */
export function fgGodownView(): FgGodownView {
  const plant = activePlant();
  const db = getDb();
  const lineIndex = new Map<string, { so: SalesOrder; proNo?: string }>();
  for (const so of Object.values(db.salesOrders)) {
    if (so.plant !== plant) continue;
    for (const l of so.lines) lineIndex.set(l.id, { so, proNo: l.productionOrderId ? db.productionOrders[l.productionOrderId]?.proNo : undefined });
  }
  const by = new Map<string, FgRow>();
  for (const b of stockBalances({ plant, zoneId: `${plant}-FG_GODOWN` })) {
    if (b.qty <= 0) continue;
    const item = db.items[b.itemId];
    if (!item) continue;
    let r = by.get(b.itemId);
    if (!r) {
      r = { itemId: item.id, itemName: item.name, itemCode: item.code, uom: item.uom, perBale: item.bagsPerBale, mto: !!item.mto, free: 0, reserved: 0, blocked: 0, reservations: [] };
      by.set(item.id, r);
    }
    if (b.reservedFor) {
      r.reserved += b.qty;
      const x = lineIndex.get(b.reservedFor);
      const ex = r.reservations.find((v) => v.soLineId === b.reservedFor);
      if (ex) ex.qty += b.qty;
      else r.reservations.push({ soLineId: b.reservedFor, soId: x?.so.id, soNo: x?.so.soNo ?? '—', customerName: (x && db.parties[x.so.customerId]?.name) || '—', proNo: x?.proNo, qty: b.qty });
    } else if (b.blocked) r.blocked += b.qty;
    else r.free += b.qty;
  }
  const rows = [...by.values()].sort((a, b) => Number(b.reserved > 0) - Number(a.reserved > 0) || a.itemName.localeCompare(b.itemName));
  return { rows, totals: { free: rows.filter((r) => r.uom === 'nos').reduce((a, r) => a + r.free, 0), reserved: rows.reduce((a, r) => a + r.reserved, 0), items: rows.length } };
}
