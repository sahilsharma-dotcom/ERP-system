/** S-74: dispatch plan, lot picking, dispatch note + outward gate pass; gate OUT for sales passes. */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { LotBlockedError, postStockMovement, stockBalances } from '@/lib/stock';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { getItem, itemLabel, zoneId } from '@/modules/masters/masters.service';
import { getCustomer } from './customers.service';
import { lineLabel } from './lines';
import { DISPATCHABLE, filterPickable, pendingQty, pickedKg, suggestFIFO, weightMismatch, type PickCandidate } from './fulfil.logic';
import { WeightMismatchError } from './fulfil.errors';
import { liveStatus, refreshSOStatus } from './soStatus.service';
import type { Dispatch, DispatchPick, GatePass, SalesOrder, SalesOrderStatus } from '@/types';
import { weightHoldCheck } from './weightHold.service';

export const DISPATCH_ROLES = ['SD', 'PH', 'WB'] as const;
export const GATE_OUT_ROLES = ['GS', 'PH'] as const;
/** SOs that can be dispatched (TC-S74-01). */
export { DISPATCHABLE };

// ───────────── Plan ─────────────

export interface PlanRow {
  soId: string;
  soNo: string;
  customerId: string;
  customerName: string;
  town: string;
  date: string;
  dueDate: string;
  status: SalesOrderStatus;
  ordered: number;
  dispatched: number;
  pending: number;
  uom: string;
  dueToday: boolean;
  overdue: boolean;
  lines: { lineId: string; label: string; pending: number; uom: string }[];
}

export function dispatchPlan(): PlanRow[] {
  const plant = activePlant();
  const t = today();
  const db = getDb();
  return Object.values(db.salesOrders)
    .filter((so) => so.plant === plant)
    .map((so) => ({ so, status: liveStatus(so) }))
    .filter(({ status }) => DISPATCHABLE.includes(status))
    .map(({ so, status }) => {
      const c = db.parties[so.customerId];
      const ordered = so.lines.reduce((s, l) => s + l.qty, 0);
      const dispatched = so.lines.reduce((s, l) => s + l.dispatchedQty, 0);
      return {
        soId: so.id, soNo: so.soNo, customerId: so.customerId, customerName: c?.name ?? so.customerId, town: c?.town ?? '', date: so.date, dueDate: so.dueDate, status,
        ordered, dispatched, pending: Math.max(0, ordered - dispatched), uom: so.lines[0]?.uom ?? 'kg', dueToday: so.dueDate === t, overdue: so.dueDate < t,
        lines: so.lines.filter((l) => pendingQty(l) > 0).map((l) => ({ lineId: l.id, label: lineLabel(l), pending: pendingQty(l), uom: l.uom })),
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.soNo.localeCompare(b.soNo));
}

// ───────────── Picking ─────────────

function rawSO(id: string): SalesOrder {
  const so = getDb().salesOrders[id];
  if (!so || so.plant !== activePlant()) throw new NotFoundError(`Sales order ${id} not found`);
  return so;
}

export interface LotOption extends PickCandidate {
  itemId: string;
  gradeId?: string;
  ageDays: number;
}

/** Every FG Godown lot of the item × grade with its balance usable by `soLineId` (before the pickable filter). */
function fgLots(itemId: string, gradeId: string | undefined, soLineId?: string): LotOption[] {
  const db = getDb();
  const plant = activePlant();
  const byLot = new Map<string, number>();
  for (const b of stockBalances({ plant, itemId, zoneId: zoneId('FG_GODOWN', plant) })) {
    if (!b.lotId || (b.gradeId ?? undefined) !== (gradeId ?? undefined)) continue;
    if (b.reservedFor && b.reservedFor !== soLineId) continue;
    byLot.set(b.lotId, (byLot.get(b.lotId) ?? 0) + b.qty);
  }
  const t = new Date(nowIso()).getTime();
  return [...byLot.entries()].map(([lotId, qty]) => {
    const lot = db.lots[lotId];
    return {
      lotId, lotNo: lot.lotNo, qty: Math.round(qty * 1000) / 1000, producedAt: lot.producedAt, qcStatus: lot.qcStatus, blocked: lot.blocked,
      reservedFor: lot.reservedFor, itemId, gradeId, ageDays: Math.max(0, Math.floor((t - new Date(lot.producedAt).getTime()) / 86400000)),
    };
  });
}

/** Lots the line may pick: QC-passed, not held, not reserved for another SO line; FIFO order (TC-S74-02). */
export const pickableLots = (itemId: string, gradeId?: string, soLineId?: string): LotOption[] => filterPickable(fgLots(itemId, gradeId, soLineId), soLineId);

export interface PickPlanLine {
  lineId: string;
  label: string;
  itemId: string;
  gradeId?: string;
  uom: string;
  ordered: number;
  dispatched: number;
  pending: number;
  lots: LotOption[];
  /** FIFO suggestion for the full pending qty (or what is available). */
  suggestion: { lotId: string; qty: number }[];
  available: number;
  /** kg per unit for bag lines (undefined for kg lines). */
  kgPerUnit?: number;
}

/** Everything the "Create dispatch" screen needs for one SO. */
export function pickPlan(soId: string): { so: SalesOrder; status: SalesOrderStatus; customerName: string; lines: PickPlanLine[] } {
  const so = rawSO(soId);
  const lines = so.lines.filter((l) => pendingQty(l) > 0).map((l) => {
    const lots = pickableLots(l.itemId, l.gradeId, l.id);
    const pending = pendingQty(l);
    return {
      lineId: l.id, label: lineLabel(l), itemId: l.itemId, gradeId: l.gradeId, uom: l.uom, kgPerUnit: getItem(l.itemId).kgPerUnit, ordered: l.qty, dispatched: l.dispatchedQty, pending, lots,
      suggestion: suggestFIFO(lots, pending), available: Math.round(lots.reduce((s, x) => s + x.qty, 0) * 1000) / 1000,
    };
  });
  return { so, status: liveStatus(so), customerName: getCustomer(so.customerId).name, lines };
}

// ───────────── Create ─────────────

export interface DispatchInput {
  soId: string;
  picks: { soLineId: string; lotId: string; qty: number }[];
  vehicleNo: string;
  driverName: string;
  driverMobile?: string;
  transporter?: string;
  lrNo?: string;
  tare?: number;
  gross?: number;
  /** The user confirmed a >1% weight mismatch (TC-S74-06). */
  acceptWeightMismatch?: boolean;
  date?: string;
}

/** Validate a dispatch without saving. Returns the computed net and mismatch flag. */
export function checkDispatch(input: DispatchInput): { picked: number; pickedKg?: number; net?: number; weightWarning: boolean } {
  const so = rawSO(input.soId);
  const status = liveStatus(so);
  if (!DISPATCHABLE.includes(status)) throw new InvalidTransitionError(`${so.soNo} cannot be dispatched (${status.toLowerCase().replace(/_/g, ' ')})`);
  const vehicleNo = normaliseVehicleNo(input.vehicleNo ?? '');
  if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no. (e.g. UK06AB1234)', { field: 'vehicleNo' });
  if (!input.driverName?.trim()) throw new ValidationError('Enter the driver name', { field: 'driverName' });
  if (input.driverMobile && !isValidMobile(input.driverMobile)) throw new ValidationError('Driver mobile must be 10 digits', { field: 'driverMobile' });
  const picks = (input.picks ?? []).filter((p) => p.qty !== 0);
  if (!picks.length) throw new ValidationError('Pick at least one lot', { field: 'picks' });
  const db = getDb();
  const perLine = new Map<string, number>();
  for (const p of picks) {
    const line = so.lines.find((l) => l.id === p.soLineId);
    if (!line) throw new ValidationError('A pick does not belong to this order', { field: 'picks' });
    if (!(p.qty > 0)) throw new ValidationError('Picked quantity must be more than 0', { field: 'picks' });
    const lot = db.lots[p.lotId];
    if (!lot || lot.plant !== so.plant) throw new ValidationError('Unknown lot', { field: 'picks' });
    if (lot.blocked) throw new LotBlockedError(`Lot ${lot.lotNo} is on ${lot.qcStatus === 'HOLD' ? 'hold' : 'a QC block'} and cannot be dispatched`);
    const opt = pickableLots(line.itemId, line.gradeId, line.id).find((o) => o.lotId === p.lotId);
    if (!opt) throw new ValidationError(`Lot ${lot.lotNo} is not QC-passed stock in the FG Godown for ${lineLabel(line)}`, { field: 'picks' });
    if (p.qty > opt.qty + 1e-6) throw new ValidationError(`Only ${opt.qty} ${line.uom} left in lot ${lot.lotNo}`, { field: 'picks' });
    perLine.set(line.id, (perLine.get(line.id) ?? 0) + p.qty);
  }
  for (const [lineId, qty] of perLine) {
    const line = so.lines.find((l) => l.id === lineId)!;
    if (qty > pendingQty(line) + 1e-6) throw new ValidationError(`${lineLabel(line)}: picked ${qty} ${line.uom} is more than the pending ${pendingQty(line)} ${line.uom}`, { field: 'picks' });
  }
  const picked = Math.round(picks.reduce((s, p) => s + p.qty, 0) * 1000) / 1000;
  let net: number | undefined;
  if (input.tare !== undefined || input.gross !== undefined) {
    if (!(Number(input.tare) > 0) || !(Number(input.gross) > 0)) throw new ValidationError('Enter both tare and gross weight', { field: 'gross' });
    net = Math.round((Number(input.gross) - Number(input.tare)) * 1000) / 1000;
    if (net <= 0) throw new ValidationError('Gross must be more than tare', { field: 'gross' });
  }
  // Compare like with like: bag lines are converted to kg via the item's kgPerUnit; skip the check when not convertible.
  const kg = pickedKg(picks.filter((p) => p.qty > 0).map((p) => { const line = so.lines.find((l) => l.id === p.soLineId)!; return { qty: p.qty, uom: line.uom, kgPerUnit: getItem(line.itemId).kgPerUnit }; }));
  return { picked, pickedKg: kg, net, weightWarning: kg !== undefined && weightMismatch(kg, net) };
}

/** Saving creates the Dispatch Note + Outward Gate Pass and posts DISPATCH movements out of the FG Godown (TC-S74-07). */
export function createDispatch(input: DispatchInput): Dispatch {
  requireRole(...DISPATCH_ROLES);
  const { net, weightWarning } = checkDispatch(input);
  if (weightWarning && !input.acceptWeightMismatch) throw new WeightMismatchError();
  return transact((db) => {
    const so = db.salesOrders[input.soId];
    const plant = so.plant;
    const date = input.date ?? today();
    const at = nowIso();
    const id = newId('dn');
    const dnNo = docNumber.next(plant, 'DN', new Date(at));
    const fg = zoneId('FG_GODOWN', plant);
    const picks: DispatchPick[] = [];
    for (const p of input.picks.filter((x) => x.qty > 0)) {
      const line = so.lines.find((l) => l.id === p.soLineId)!;
      // Reserved-for-the-line stock first, then free stock of the lot.
      let need = p.qty;
      const buckets = stockBalances({ plant, itemId: line.itemId, zoneId: fg, lotId: p.lotId })
        .filter((b) => (b.gradeId ?? undefined) === (line.gradeId ?? undefined) && b.qty > 0 && (!b.reservedFor || b.reservedFor === line.id))
        .sort((a, b) => (a.reservedFor ? 0 : 1) - (b.reservedFor ? 0 : 1));
      for (const b of buckets) {
        if (need <= 1e-9) break;
        const take = Math.min(b.qty, need);
        postStockMovement({ plant, itemId: line.itemId, gradeId: line.gradeId, zoneId: fg, lotId: p.lotId, reservedFor: b.reservedFor, qty: -take, uom: line.uom, refType: 'DISPATCH', refId: id, refNo: dnNo, at });
        need -= take;
      }
      if (need > 1e-6) throw new ValidationError(`Lot ${db.lots[p.lotId].lotNo} does not have ${p.qty} ${line.uom} left`, { field: 'picks' });
      line.dispatchedQty = Math.round((line.dispatchedQty + p.qty) * 1000) / 1000;
      const pick: DispatchPick = { soLineId: line.id, lotId: p.lotId, itemId: line.itemId, gradeId: line.gradeId, qty: p.qty };
      if (!pick.gradeId) delete pick.gradeId;
      picks.push(pick);
    }
    const vehicleNo = normaliseVehicleNo(input.vehicleNo);
    const qty = picks.reduce((s, p) => s + p.qty, 0);
    const gp: GatePass = {
      id: newId('gp'), plant, passNo: docNumber.next(plant, 'GPO', new Date(at)), type: 'OUTWARD', status: 'INSIDE',
      vehicleNo, driverName: input.driverName.trim(), driverMobile: input.driverMobile || undefined, partyId: so.customerId,
      refType: 'DISPATCH', refId: id, materialType: [...new Set(picks.map((p) => itemLabel(p.itemId, p.gradeId)))].join(', '),
      approxQty: qty, inAt: at, createdAt: at,
    };
    for (const k of Object.keys(gp) as (keyof GatePass)[]) if (gp[k] === undefined) delete gp[k];
    db.gatePasses[gp.id] = gp;
    const d: Dispatch = {
      id, plant, dnNo, soId: so.id, customerId: so.customerId, date, picks, vehicleNo, driverName: input.driverName.trim(),
      transporter: input.transporter?.trim() || undefined, lrNo: input.lrNo?.trim() || undefined,
      tare: input.tare, gross: input.gross, net, weightWarning: weightWarning || undefined, gatePassId: gp.id, createdAt: at,
    };
    for (const k of Object.keys(d) as (keyof Dispatch)[]) if (d[k] === undefined) delete d[k];
    db.dispatches[id] = d;
    refreshSOStatus(so.id);
    emit('dispatch.created', { dispatchId: id, soId: so.id });
    emit('so.changed', { soId: so.id });
    return d;
  });
}

// ───────────── Read ─────────────

export interface DispatchRow extends Dispatch {
  soNo: string;
  customerName: string;
  qty: number;
  uom: string;
  gatePassNo?: string;
  gateStatus?: GatePass['status'];
  invoiceNo?: string;
  items: string;
}

export function listDispatches(f: { soId?: string; customerId?: string; invoiced?: boolean } = {}): DispatchRow[] {
  const plant = activePlant();
  const db = getDb();
  return Object.values(db.dispatches)
    .filter((d) => d.plant === plant && (!f.soId || d.soId === f.soId) && (!f.customerId || d.customerId === f.customerId))
    .filter((d) => f.invoiced === undefined || !!d.invoiceId === f.invoiced)
    .map((d) => {
      const gp = db.gatePasses[d.gatePassId];
      return {
        ...d, soNo: db.salesOrders[d.soId]?.soNo ?? '', customerName: db.parties[d.customerId]?.name ?? d.customerId,
        qty: Math.round(d.picks.reduce((s, p) => s + p.qty, 0) * 1000) / 1000,
        uom: db.items[d.picks[0]?.itemId]?.uom ?? 'kg',
        gatePassNo: gp?.passNo, gateStatus: gp?.status, invoiceNo: d.invoiceId ? db.invoices[d.invoiceId]?.invoiceNo : undefined,
        items: [...new Set(d.picks.map((p) => itemLabel(p.itemId, p.gradeId)))].join(', '),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.dnNo.localeCompare(a.dnNo));
}

export function getDispatch(id: string): Dispatch {
  const d = getDb().dispatches[id];
  if (!d || d.plant !== activePlant()) throw new NotFoundError(`Dispatch ${id} not found`);
  return d;
}

export interface DispatchView {
  dispatch: Dispatch;
  so: SalesOrder;
  customer: ReturnType<typeof getCustomer>;
  gatePass: GatePass;
  invoiceNo?: string;
  picks: (DispatchPick & { lotNo: string; label: string; uom: string; producedAt: string })[];
  qty: number;
  /** Picked quantity in kg (bags converted via kgPerUnit); undefined if not convertible. */
  qtyKg?: number;
}

export function dispatchView(id: string): DispatchView {
  const d = getDispatch(id);
  const db = getDb();
  return {
    dispatch: d, so: db.salesOrders[d.soId], customer: getCustomer(d.customerId), gatePass: db.gatePasses[d.gatePassId],
    invoiceNo: d.invoiceId ? db.invoices[d.invoiceId]?.invoiceNo : undefined,
    picks: d.picks.map((p) => ({ ...p, lotNo: db.lots[p.lotId]?.lotNo ?? p.lotId, label: itemLabel(p.itemId, p.gradeId), uom: db.items[p.itemId]?.uom ?? 'kg', producedAt: db.lots[p.lotId]?.producedAt ?? '' })),
    qty: Math.round(d.picks.reduce((s, p) => s + p.qty, 0) * 1000) / 1000,
    qtyKg: pickedKg(d.picks.map((p) => ({ qty: p.qty, uom: db.items[p.itemId]?.uom ?? 'kg', kgPerUnit: db.items[p.itemId]?.kgPerUnit }))),
  };
}

// ───────────── Gate passes created by sales (read API for the gate lane, S-80..S-83) ─────────────

export function listSalesGatePasses(f: { type?: GatePass['type'] | GatePass['type'][]; status?: GatePass['status'] | GatePass['status'][] } = {}): GatePass[] {
  const plant = activePlant();
  const types = f.type ? ([] as GatePass['type'][]).concat(f.type) : (['OUTWARD', 'SCRAP'] as GatePass['type'][]);
  const sts = f.status ? ([] as GatePass['status'][]).concat(f.status) : undefined;
  return Object.values(getDb().gatePasses)
    .filter((g) => g.plant === plant && types.includes(g.type) && (g.refType === 'DISPATCH' || g.refType === 'SCRAP_SALE'))
    .filter((g) => !sts || sts.includes(g.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface OutCheckItem {
  key: 'invoice' | 'eway' | 'seal' | 'approval' | 'weight';
  label: string;
  done: boolean;
}

/** S-81 checklist for an outward / scrap pass, and whether Mark OUT is allowed. */
export function gatePassOutCheck(gatePassId: string, sealNo?: string): { canMarkOut: boolean; reason?: string; items: OutCheckItem[] } {
  const gp = getDb().gatePasses[gatePassId];
  if (!gp || gp.plant !== activePlant()) throw new NotFoundError(`Gate pass ${gatePassId} not found`);
  if (gp.status === 'CLOSED' || gp.status === 'OUT') return { canMarkOut: false, reason: 'Already out', items: [] };
  if (gp.type === 'SCRAP' || gp.type === 'RETURNABLE') {
    const approved = gp.status === 'APPROVED';
    const items: OutCheckItem[] = [{ key: 'approval', label: 'Plant Head approval', done: approved }];
    if (gp.status === 'REJECTED' || gp.status === 'CANCELLED') return { canMarkOut: false, reason: 'Rejected', items };
    return { canMarkOut: approved, reason: approved ? undefined : 'Awaiting approval', items };
  }
  if (gp.type === 'OUTWARD') {
    const seal = (sealNo ?? gp.sealNo ?? '').trim();
    const items: OutCheckItem[] = [
      { key: 'invoice', label: 'Tax invoice', done: !!gp.invoiceId },
      { key: 'eway', label: 'E-way bill no.', done: !!gp.ewayBillNo },
      { key: 'seal', label: 'Seal no. entered', done: !!seal },
    ];
    const weight = weightHoldCheck(gp.id); // ticket 14
    if (weight) items.push({ key: 'weight', label: weight.label, done: weight.done });
    const missing = items.find((i) => !i.done);
    return { canMarkOut: !missing, reason: missing ? (missing.key === 'weight' ? weight!.missing : `${missing.label} missing`) : undefined, items };
  }
  return { canMarkOut: gp.status === 'INSIDE', items: [] };
}

/**
 * Mark an OUTWARD / SCRAP pass OUT at the gate: records the out-time, closes the pass and emits `gate.out`
 * (the scrap-sale listener then posts the Scrap Yard movement, S-76 AC3). The gate lane may call this or
 * implement its own Mark OUT that emits `gate.out`.
 */
export function markSalesGatePassOut(gatePassId: string, opts: { sealNo?: string } = {}): GatePass {
  requireRole(...GATE_OUT_ROLES);
  const check = gatePassOutCheck(gatePassId, opts.sealNo);
  if (!check.canMarkOut) throw new InvalidTransitionError(check.reason ?? 'This vehicle cannot go out yet');
  return transact((db) => {
    const gp = db.gatePasses[gatePassId];
    if (opts.sealNo?.trim()) gp.sealNo = opts.sealNo.trim();
    gp.outAt = nowIso();
    gp.status = 'CLOSED';
    emit('gate.out', { gatePassId });
    return gp;
  });
}
