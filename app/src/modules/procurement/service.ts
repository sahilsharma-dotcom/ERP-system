/**
 * Scrap procurement service (S-10 … S-19). Synchronous business operations against the
 * store; `api.ts` wraps each in `apiCall`. Every write runs inside `transact`.
 */
import { NotFoundError, ValidationError } from '@/lib/errors';
import { emit } from '@/lib/events';
import { docNumber } from '@/lib/docNumber';
import { gstSplit, round2 } from '@/lib/gst';
import { postStockMovement } from '@/lib/stock';
import { addDays, daysBetween, istDate, minutesBetween, nowIso, today } from '@/lib/time';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { getDb, newId, transact, type DbDraft } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { createApproval, approve, reject, pendingFor } from '@/modules/approvals/service';
import type { ApproveContext } from '@/modules/approvals/approval.registry';
import { completeReceiptSlip, openReceiptSlip, receiptSlip, receiptWeights, withWeights, type WeighedReceipt } from '@/modules/weighbridge/scrapFlow';
import type {
  ApprovalItem, Deduction, GatePass, Grn, Party, PaymentMode, PlantSettings, PurchaseBill, PurchaseOrder, ScrapGradeLine, ScrapReceipt, ScrapReceiptStatus,
} from '@/types';
import {
  AlreadyBilledError, AlreadyPendingError, OverpaymentError, ReceiptLockedError, TareNotLessThanGrossError, VehicleAlreadyInsideError,
} from './errors';
import { assertTransition, canRework, isLocked } from './logic.status';
import { assertBillPayable, billHoldState, type BillHoldState } from './paymentHold';
import {
  SCRAP_GRADES, acceptedKg, defaultDeduction, deviationPct, duesBucket, isRateAboveThreshold, isStuck, lineAmount, sortingVariance, toPct,
  totalAccepted, validatePayment, validateRate, validateWeight, weightedAverage, type DuesBucket,
} from './logic';

export const SCRAP_RATE = 'SCRAP_RATE';
export const SCRAP_ITEM = 'PET_BALES';
export const MATERIAL_TYPES = ['PET bales', 'Mixed plastic', 'Other'] as const;

const settings = (): PlantSettings => getDb().settings[activePlant()]!;
const gradeName = (id: string) => getDb().grades[id]?.name ?? id;
const dealerOf = (id: string): Party | undefined => getDb().parties[id];
const dealerLabel = (p?: Party) => (p ? `${p.name}, ${p.town}` : '—');

function receiptDraft(db: DbDraft, id: string): ScrapReceipt {
  const r = db.scrapReceipts[id];
  if (!r || r.plant !== activePlant()) throw new NotFoundError(`Scrap receipt ${id} not found`);
  return r as ScrapReceipt;
}

function setStatus(r: ScrapReceipt, status: ScrapReceiptStatus): void {
  const at = nowIso();
  r.status = status;
  r.statusAt = at;
  r.history.push({ status, at, by: currentRole() });
  emit('scrap.statusChanged', { receiptId: r.id, status });
}

/** When a receipt's commercial data is edited before approval, an open rate approval is withdrawn. */
function withdrawPending(db: DbDraft, r: ScrapReceipt): void {
  for (const a of Object.values(db.approvals)) {
    if (a.refType === 'SCRAP_RECEIPT' && a.refId === r.id && a.status === 'PENDING') {
      a.status = 'REJECTED';
      a.reason = 'Withdrawn: receipt edited before approval';
      a.decidedBy = currentRole();
      a.decidedAt = nowIso();
    }
  }
}

export const approvedAt = (r: ScrapReceipt): string | undefined => [...r.history].reverse().find((h) => h.status === 'APPROVED')?.at;
const isApproved = (r: ScrapReceipt) => r.status === 'APPROVED' || r.status === 'BILLED' || r.status === 'PAID';
const plantReceipts = (): ScrapReceipt[] => Object.values(getDb().scrapReceipts).filter((r) => r.plant === activePlant());
export { totalAccepted };

// ─────────────────────────── S-10 gate IN ───────────────────────────
export interface TruckInInput {
  vehicle: string;
  dealerId: string;
  driverName?: string;
  driverMobile?: string;
  materialType?: string;
  approxQty?: number;
  photoRef?: string;
}

export function truckIn(input: TruckInInput): { gatePass: GatePass; receipt: ScrapReceipt } {
  requireRole('GS', 'PH');
  const vehicleNo = normaliseVehicleNo(input.vehicle ?? '');
  if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no., e.g. UK06AB1234', { field: 'vehicle' });
  const dealer = input.dealerId ? dealerOf(input.dealerId) : undefined;
  if (!dealer || dealer.plant !== activePlant()) throw new ValidationError('Select a dealer', { field: 'dealerId' });
  const mobile = input.driverMobile?.trim();
  if (mobile && !isValidMobile(mobile)) throw new ValidationError('Driver mobile must be 10 digits', { field: 'driverMobile' });
  if (input.approxQty !== undefined && (!Number.isFinite(input.approxQty) || input.approxQty < 0)) throw new ValidationError('Approx. quantity cannot be negative', { field: 'approxQty' });
  const plant = activePlant();
  return transact((db) => {
    const inside = Object.values(db.gatePasses).find((p) => p.plant === plant && p.vehicleNo === vehicleNo && p.status === 'INSIDE');
    if (inside) throw new VehicleAlreadyInsideError(`${vehicleNo} is already inside the plant (${inside.passNo})`);
    const at = nowIso();
    const gpId = newId('gp');
    const srId = newId('sr');
    const materialType = input.materialType || 'PET bales';
    const gatePass: GatePass = {
      id: gpId, plant, passNo: docNumber.next(plant, 'GPI'), type: 'INWARD', status: 'INSIDE', vehicleNo,
      driverName: input.driverName?.trim() || undefined, driverMobile: mobile || undefined, partyId: dealer.id,
      refType: 'SCRAP_RECEIPT', refId: srId, materialType, approxQty: input.approxQty, photoRef: input.photoRef, inAt: at, createdAt: at,
    };
    const receipt: ScrapReceipt = {
      id: srId, plant, receiptNo: docNumber.next(plant, 'SR'), status: 'AT_GATE', statusAt: at, dealerId: dealer.id, vehicleNo,
      driverName: input.driverName?.trim() ?? '', driverMobile: mobile ?? '', materialType, approxQty: input.approxQty, photoRef: input.photoRef,
      gatePassId: gpId, inAt: at, lines: [], history: [{ status: 'AT_GATE', at, by: currentRole() }],
    };
    for (const o of [gatePass, receipt] as unknown as Record<string, unknown>[]) for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
    db.gatePasses[gpId] = gatePass;
    db.scrapReceipts[srId] = receipt;
    emit('gate.truckIn', { gatePassId: gpId, scrapReceiptId: srId });
    return { gatePass, receipt };
  });
}

export interface InsideTruck {
  gatePassId: string;
  passNo: string;
  vehicleNo: string;
  driverName?: string;
  dealerName: string;
  materialType?: string;
  inAt: string;
  receiptId?: string;
  receiptNo?: string;
  status?: ScrapReceiptStatus;
}

/** Inward scrap vehicles still inside the plant, newest first. */
export function listInside(): InsideTruck[] {
  const db = getDb();
  return Object.values(db.gatePasses)
    .filter((p) => p.plant === activePlant() && p.type === 'INWARD' && p.status === 'INSIDE')
    .map((p) => {
      const r = p.refType === 'SCRAP_RECEIPT' && p.refId ? db.scrapReceipts[p.refId] : undefined;
      return {
        gatePassId: p.id, passNo: p.passNo, vehicleNo: p.vehicleNo ?? '', driverName: p.driverName, dealerName: dealerLabel(p.partyId ? db.parties[p.partyId] : undefined),
        materialType: p.materialType, inAt: p.inAt ?? p.createdAt, receiptId: r?.id, receiptNo: r?.receiptNo, status: r?.status,
      };
    })
    .sort((a, b) => b.inAt.localeCompare(a.inAt) || b.gatePassId.localeCompare(a.gatePassId, undefined, { numeric: true }));
}

// ─────────────────────────── S-11 weighbridge ───────────────────────────
/** Gross opens the receipt's weigh slip (ticket 13: the slip is the only place a receipt's weights live). */
export function recordGross(receiptId: string, kg: number): WeighedReceipt {
  requireRole('WB', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    assertTransition(r.status, 'WEIGHED_GROSS');
    const gross = validateWeight(kg, 'Gross');
    if (receiptSlip(db, r.id)) throw new ValidationError(`${r.receiptNo} already has a weigh slip`, { field: 'gross' });
    openReceiptSlip(db, r, { kg: gross });
    setStatus(r, 'WEIGHED_GROSS');
    return withWeights(r, db);
  });
}

export function markUnloaded(receiptId: string): ScrapReceipt {
  requireRole('WB', 'SK', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    assertTransition(r.status, 'UNLOADED');
    r.unloadedAt = nowIso();
    setStatus(r, 'UNLOADED');
    return r;
  });
}

/** Tare completes the receipt's weigh slip, which then holds gross, tare and net. */
export function recordTare(receiptId: string, kg: number): WeighedReceipt {
  requireRole('WB', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    assertTransition(r.status, 'WEIGHED_TARE');
    const tare = validateWeight(kg, 'Tare');
    const slip = receiptSlip(db, r.id);
    const gross = slip?.status === 'OPEN' ? slip.firstWeight : 0;
    if (!slip || tare >= gross) throw new TareNotLessThanGrossError(`Tare (${tare} kg) must be less than gross (${gross} kg)`);
    completeReceiptSlip(slip, { kg: tare });
    setStatus(r, 'WEIGHED_TARE');
    return withWeights(r, db);
  });
}

export interface QueueRow {
  id: string;
  receiptNo: string;
  vehicleNo: string;
  dealerName: string;
  status: ScrapReceiptStatus;
  inAt: string;
  statusAt: string;
  gross?: number;
  tare?: number;
  net?: number;
  weighSlipNo?: string;
}

const queueRow = (r: WeighedReceipt): QueueRow => ({
  id: r.id, receiptNo: r.receiptNo, vehicleNo: r.vehicleNo, dealerName: dealerLabel(dealerOf(r.dealerId)), status: r.status, inAt: r.inAt,
  statusAt: r.statusAt, gross: r.gross, tare: r.tare, net: r.net, weighSlipNo: r.weighSlipNo,
});

/** S-11 AC1: trucks waiting for gross, unloading, waiting for tare, and today's completed weighments. */
export function weighbridgeQueue() {
  const rs = plantReceipts().map((r) => withWeights(r)).sort((a, b) => a.inAt.localeCompare(b.inAt));
  const t = today();
  return {
    awaitingGross: rs.filter((r) => r.status === 'AT_GATE').map(queueRow),
    unloading: rs.filter((r) => r.status === 'WEIGHED_GROSS').map(queueRow),
    awaitingTare: rs.filter((r) => r.status === 'UNLOADED').map(queueRow),
    completedToday: rs.filter((r) => r.tareAt && istDate(r.tareAt) === t).map(queueRow).reverse(),
  };
}

// ─────────────────────────── S-12 sorting ───────────────────────────
function assertEditable(r: ScrapReceipt, to: 'SORTED' | 'DEDUCTED'): void {
  if (isLocked(r.status)) throw new ReceiptLockedError();
  const forward = to === 'SORTED' ? r.status === 'WEIGHED_TARE' : r.status === 'SORTED';
  if (!forward && !canRework(r.status, to)) assertTransition(r.status, to);
}

export function saveSorting(receiptId: string, kgByGrade: Record<string, number>): ScrapReceipt {
  requireRole('PO', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    assertEditable(r, 'SORTED');
    for (const g of SCRAP_GRADES) {
      const v = kgByGrade[g] ?? 0;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new ValidationError(`${gradeName(g)}: kg cannot be negative`, { field: g });
    }
    const { net } = receiptWeights(db, r.id);
    const v = sortingVariance(net ?? 0, SCRAP_GRADES.map((g) => kgByGrade[g] ?? 0), settings().sortingTolerancePct);
    if (!v.withinTolerance) {
      throw new ValidationError(`Sorted total ${v.sortedKg} kg differs from net ${net} kg by ${v.diffKg} kg (more than ±${settings().sortingTolerancePct}%)`, { field: 'total' });
    }
    const prev = new Map(r.lines.map((l) => [l.gradeId, l]));
    r.lines = SCRAP_GRADES.map((g) => {
      const line: ScrapGradeLine = { gradeId: g, sortedKg: kgByGrade[g] ?? 0 };
      const old = prev.get(g);
      if (old?.rate !== undefined) line.rate = old.rate;
      return line;
    });
    withdrawPending(db, r);
    setStatus(r, 'SORTED');
    return r;
  });
}

// ─────────────────────────── S-13 deductions ───────────────────────────
export function saveDeductions(receiptId: string, deductions: Record<string, Partial<Deduction>> = {}): ScrapReceipt {
  requireRole('PO', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    assertEditable(r, 'DEDUCTED');
    r.lines = r.lines.map((l) => {
      const d: Deduction = { ...defaultDeduction(l.gradeId), ...(l.deduction ?? {}), ...(deductions[l.gradeId] ?? {}) };
      return { ...l, deduction: d, acceptedKg: acceptedKg(l.sortedKg, toPct(d), d.fixedKg) };
    });
    withdrawPending(db, r);
    setStatus(r, 'DEDUCTED');
    return r;
  });
}

// ─────────────────────────── S-14 rates ───────────────────────────
export interface RatePoint {
  date: string;
  rate: number;
  kg: number;
  receiptId: string;
  receiptNo: string;
}

function approvedPoints(gradeId: string, dealerId?: string): RatePoint[] {
  const out: RatePoint[] = [];
  for (const r of plantReceipts()) {
    if (!isApproved(r) || (dealerId && r.dealerId !== dealerId)) continue;
    const l = r.lines.find((x) => x.gradeId === gradeId);
    const rate = l?.finalRate ?? l?.rate;
    if (!l || !rate || !l.acceptedKg) continue;
    out.push({ date: istDate(approvedAt(r) ?? r.inAt), rate, kg: l.acceptedKg, receiptId: r.id, receiptNo: r.receiptNo });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.receiptNo.localeCompare(a.receiptNo));
}

/** The dealer's N most recent approved rates for a grade, newest first (S-14 AC2). */
export const lastRates = (dealerId: string, gradeId: string, n = 5): RatePoint[] => approvedPoints(gradeId, dealerId).slice(0, n);

/** Today's kg-weighted average approved rate across dealers; falls back to the latest day with data. */
export function todayAverageRate(gradeId: string, on: string = today()): { rate: number; asOf: string; kg: number } | null {
  const pts = approvedPoints(gradeId).filter((p) => p.date <= on);
  if (!pts.length) return null;
  const day = pts.some((p) => p.date === on) ? on : pts[0].date;
  const sel = pts.filter((p) => p.date === day);
  return { rate: weightedAverage(sel)!, asOf: day, kg: sel.reduce((a, p) => a + p.kg, 0) };
}

export interface RateContextLine {
  gradeId: string;
  gradeName: string;
  acceptedKg: number;
  last5: RatePoint[];
  last5Avg: number | null;
  todayAvg: { rate: number; asOf: string; kg: number } | null;
}

/** Reference prices for the rate step. */
export function rateContext(receiptId: string): { thresholdPct: number; gstRate: number; lines: RateContextLine[] } {
  const r = getDb().scrapReceipts[receiptId];
  if (!r) throw new NotFoundError(`Scrap receipt ${receiptId} not found`);
  return {
    thresholdPct: settings().rateThresholdPct,
    gstRate: getDb().items[SCRAP_ITEM]?.gstRate ?? 5,
    lines: r.lines.map((l) => {
      const last5 = lastRates(r.dealerId, l.gradeId, 5);
      return {
        gradeId: l.gradeId, gradeName: gradeName(l.gradeId), acceptedKg: l.acceptedKg ?? 0, last5,
        last5Avg: last5.length ? round2(last5.reduce((a, p) => a + p.rate, 0) / last5.length) : null, todayAvg: todayAverageRate(l.gradeId),
      };
    }),
  };
}

export interface ScrapRatePayloadLine {
  gradeId: string;
  gradeName: string;
  acceptedKg: number;
  rate: number;
  amount: number;
  last5Avg: number | null;
  todayAvg: number | null;
  /** Deviation vs the last-5 average (%), null if no history. */
  deviationPct: number | null;
  flagged: boolean;
  remark?: string;
}

export interface ScrapRatePayload {
  receiptId: string;
  receiptNo: string;
  dealerName: string;
  dealerRegistered: boolean;
  vehicleNo: string;
  netKg: number;
  thresholdPct: number;
  gstRate: number;
  lines: ScrapRatePayloadLine[];
  total: number;
}

export function submitRates(receiptId: string, rates: Record<string, number>, remarks: Record<string, string> = {}): ApprovalItem {
  requireRole('PO', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    if (pendingFor('SCRAP_RECEIPT', r.id)) throw new AlreadyPendingError();
    if (isLocked(r.status)) throw new ReceiptLockedError();
    assertTransition(r.status, 'RATE_PENDING_APPROVAL');
    const ctx = rateContext(r.id);
    const payloadLines: ScrapRatePayloadLine[] = [];
    r.lines = r.lines.map((l) => {
      const c = ctx.lines.find((x) => x.gradeId === l.gradeId)!;
      const kg = l.acceptedKg ?? 0;
      if (kg <= 0) {
        const { rate: _r, remark: _m, ...rest } = l;
        return rest;
      }
      const rate = rates[l.gradeId];
      if (rate === undefined || rate === null || Number.isNaN(rate)) throw new ValidationError(`Enter a rate for ${gradeName(l.gradeId)}`, { field: l.gradeId });
      validateRate(rate, `${gradeName(l.gradeId)} rate`);
      const flagged = isRateAboveThreshold(rate, c.todayAvg?.rate, ctx.thresholdPct);
      const remark = remarks[l.gradeId]?.trim();
      if (flagged && !remark) throw new ValidationError(`${gradeName(l.gradeId)}: a remark is required for a rate more than ${ctx.thresholdPct}% above today's average`, { field: `${l.gradeId}.remark` });
      payloadLines.push({
        gradeId: l.gradeId, gradeName: gradeName(l.gradeId), acceptedKg: kg, rate, amount: lineAmount(kg, rate), last5Avg: c.last5Avg,
        todayAvg: c.todayAvg?.rate ?? null, deviationPct: deviationPct(rate, c.last5Avg), flagged, remark,
      });
      const next: ScrapGradeLine = { ...l, rate };
      if (remark) next.remark = remark;
      else delete next.remark;
      return next;
    });
    const total = round2(payloadLines.reduce((a, l) => a + l.amount, 0));
    r.totalValue = total;
    const dealer = dealerOf(r.dealerId);
    const payload: ScrapRatePayload = {
      receiptId: r.id, receiptNo: r.receiptNo, dealerName: dealerLabel(dealer), dealerRegistered: !!dealer?.gstRegistered, vehicleNo: r.vehicleNo,
      netKg: receiptWeights(db, r.id).net ?? 0, thresholdPct: ctx.thresholdPct, gstRate: ctx.gstRate, lines: payloadLines, total,
    };
    const item = createApproval({
      type: SCRAP_RATE, refType: 'SCRAP_RECEIPT', refId: r.id, refNo: r.receiptNo, title: `Scrap rate · ${dealer?.name ?? ''} · ${r.vehicleNo}`,
      keyValue: total, keyValueKind: 'INR', payload, originalValues: { rates: Object.fromEntries(payloadLines.map((l) => [l.gradeId, l.rate])) },
    });
    r.approvalId = item.id;
    setStatus(r, 'RATE_PENDING_APPROVAL');
    return item;
  });
}

// ─────────────────────────── S-15 approval ───────────────────────────
export interface ScrapRateValues {
  rates: Record<string, number>;
}

/** onApprove for SCRAP_RATE: post-facto PO + GRN + Bale Yard stock, all in the approval's transaction. */
export function onApproveScrapRate(item: ApprovalItem, ctx: ApproveContext): void {
  transact((db) => {
    const r = receiptDraft(db, item.refId);
    assertTransition(r.status, 'APPROVED');
    const original = (item.originalValues as ScrapRateValues | undefined)?.rates ?? {};
    const final = (ctx.finalValues as ScrapRateValues | undefined)?.rates ?? {};
    const plant = r.plant;
    const date = today();
    const item0 = db.items[SCRAP_ITEM];
    const lines = r.lines.map((l) => {
      if (!l.acceptedKg) return l;
      const rate = final[l.gradeId] ?? original[l.gradeId] ?? l.rate;
      validateRate(rate as number, `${gradeName(l.gradeId)} rate`);
      return { ...l, finalRate: rate as number };
    });
    const paid = lines.filter((l) => (l.acceptedKg ?? 0) > 0);
    const at = nowIso();
    const po: PurchaseOrder = {
      id: newId('po'), plant, poNo: docNumber.next(plant, 'PO'), postFacto: true, supplierId: r.dealerId, date, status: 'CLOSED',
      terms: 'Post-facto PO for scrap received at the gate', scrapReceiptId: r.id, createdAt: at,
      lines: paid.map((l) => ({ itemId: SCRAP_ITEM, gradeId: l.gradeId, qty: l.acceptedKg!, uom: 'kg', rate: l.finalRate!, gstRate: item0?.gstRate ?? 5, receivedQty: l.acceptedKg! })),
    };
    db.purchaseOrders[po.id] = po;
    const zone = `${plant}-BALE_YARD`;
    const grn: Grn = {
      id: newId('grn'), plant, grnNo: docNumber.next(plant, 'GRN'), poId: po.id, supplierId: r.dealerId, zoneId: zone, date,
      lines: paid.map((l) => ({ itemId: SCRAP_ITEM, gradeId: l.gradeId, qty: l.acceptedKg!, rate: l.finalRate!, status: 'OK' })),
      scrapReceiptId: r.id, gatePassId: r.gatePassId, createdAt: at,
    };
    db.grns[grn.id] = grn;
    for (const l of paid) {
      postStockMovement({ plant, itemId: SCRAP_ITEM, gradeId: l.gradeId, zoneId: zone, qty: l.acceptedKg!, uom: 'kg', refType: 'GRN', refId: grn.id, refNo: grn.grnNo });
    }
    r.lines = lines;
    r.poId = po.id;
    r.grnId = grn.id;
    r.totalValue = round2(paid.reduce((a, l) => a + lineAmount(l.acceptedKg!, l.finalRate!), 0));
    setStatus(r, 'APPROVED');
    emit('grn.created', { grnId: grn.id, poId: po.id, scrapReceiptId: r.id });
  });
}

export function onRejectScrapRate(item: ApprovalItem): void {
  transact((db) => {
    const r = receiptDraft(db, item.refId);
    assertTransition(r.status, 'REJECTED');
    setStatus(r, 'REJECTED');
  });
}

/** PH approves (optionally with modified rates). */
export const approveScrapRate = (approvalId: string, rates?: Record<string, number>): ApprovalItem =>
  approve(approvalId, rates ? { finalValues: { rates } satisfies ScrapRateValues } : {});

export const rejectScrapRate = (approvalId: string, reason: string): ApprovalItem => reject(approvalId, reason);

// ─────────────────────────── S-16 bills ───────────────────────────
export interface BillInput {
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  /** Registered dealers: bill taxable amount (defaults to the GRN value). */
  amount?: number;
  date?: string;
}

export const grnAmount = (grn: Grn): number => round2(grn.lines.reduce((a, l) => a + l.qty * l.rate, 0));
export const RCM_NOTE = 'Treatment to be confirmed by CA';

export function billPreview(receiptId: string): { grnAmount: number; registered: boolean; gstRate: number; dealer: Party; stateCode: string; plantState: string } {
  const db = getDb();
  const r = db.scrapReceipts[receiptId];
  if (!r) throw new NotFoundError(`Scrap receipt ${receiptId} not found`);
  const grn = r.grnId ? db.grns[r.grnId] : undefined;
  const dealer = dealerOf(r.dealerId)!;
  return {
    grnAmount: grn ? grnAmount(grn) : 0, registered: dealer.gstRegistered, gstRate: db.items[SCRAP_ITEM]?.gstRate ?? 5, dealer,
    stateCode: dealer.stateCode, plantState: db.plants[r.plant]?.stateCode ?? '05',
  };
}

export function createBill(receiptId: string, input: BillInput = {}): PurchaseBill {
  requireRole('PO', 'PH');
  return transact((db) => {
    const r = receiptDraft(db, receiptId);
    if (r.billId) throw new AlreadyBilledError();
    assertTransition(r.status, 'BILLED');
    const grn = r.grnId ? db.grns[r.grnId] : undefined;
    if (!grn) throw new NotFoundError('GRN not found for this receipt');
    const dealer = dealerOf(r.dealerId)!;
    const gAmt = grnAmount(grn);
    const registered = dealer.gstRegistered;
    let taxable = gAmt;
    if (registered) {
      if (!input.supplierInvoiceNo?.trim()) throw new ValidationError('Dealer invoice no. is required', { field: 'supplierInvoiceNo' });
      if (!input.supplierInvoiceDate) throw new ValidationError('Dealer invoice date is required', { field: 'supplierInvoiceDate' });
      if (input.amount !== undefined) {
        if (!Number.isFinite(input.amount) || input.amount <= 0) throw new ValidationError('Bill amount must be more than ₹0', { field: 'amount' });
        taxable = round2(input.amount);
      }
    }
    const gstRate = db.items[SCRAP_ITEM]?.gstRate ?? 5;
    const split = gstSplit(taxable, gstRate, dealer.stateCode, db.plants[r.plant]?.stateCode ?? '05');
    const date = input.date ?? today();
    const rcm = !registered;
    const diff = round2(taxable - gAmt);
    const bill: PurchaseBill = {
      id: newId('bill'), plant: r.plant, billNo: docNumber.next(r.plant, rcm ? 'SIV' : 'PB'), kind: rcm ? 'SELF_INVOICE' : 'SUPPLIER_INVOICE',
      supplierId: dealer.id, grnId: grn.id, scrapReceiptId: r.id, date, taxable, cgst: split.cgst, sgst: split.sgst, igst: split.igst,
      // RCM: the dealer is paid the taxable value; the tax is the plant's own liability.
      total: rcm ? taxable : round2(taxable + split.total), grnAmount: gAmt, rcm, dueDate: addDays(date, settings().paymentDays),
      paymentStatus: 'PENDING', payments: [], createdAt: nowIso(),
    };
    if (registered) {
      bill.supplierInvoiceNo = input.supplierInvoiceNo!.trim();
      bill.supplierInvoiceDate = input.supplierInvoiceDate;
    }
    if (diff !== 0) bill.differsBy = diff;
    if (rcm) bill.note = RCM_NOTE;
    db.bills[bill.id] = bill;
    r.billId = bill.id;
    setStatus(r, 'BILLED');
    emit('bill.created', { billId: bill.id });
    return bill;
  });
}

// ─────────────────────────── S-17 payments ───────────────────────────
export const billPaid = (b: PurchaseBill): number => round2(b.payments.reduce((a, p) => a + (p.reversed ? 0 : p.amount), 0));
export const billBalance = (b: PurchaseBill): number => round2(b.total - billPaid(b));

export function recordPayment(billId: string, p: { amount: number; mode: PaymentMode | string; reference?: string; date?: string }): PurchaseBill {
  requireRole('PO', 'PH', 'AC'); // AC: Payment vouchers adjust bills through here (ticket 08)
  validatePayment(p);
  return transact((db) => {
    const b = db.bills[billId];
    if (!b || b.plant !== activePlant()) throw new NotFoundError(`Bill ${billId} not found`);
    assertBillPayable(b.id); // ticket 17: payment hold
    const balance = billBalance(b);
    if (p.amount > balance + 0.001) throw new OverpaymentError(`Payment ₹${p.amount} is more than the balance ₹${balance}`, { balance });
    b.payments.push({ amount: p.amount, mode: p.mode as PaymentMode, reference: p.reference?.trim() || undefined, date: p.date ?? today(), at: nowIso() });
    if (b.payments[b.payments.length - 1].reference === undefined) delete b.payments[b.payments.length - 1].reference;
    b.paymentStatus = billBalance(b) <= 0.001 ? 'PAID' : 'PART_PAID';
    if (b.paymentStatus === 'PAID' && b.scrapReceiptId) {
      const r = db.scrapReceipts[b.scrapReceiptId];
      if (r && r.status === 'BILLED') setStatus(r, 'PAID');
    }
    emit('bill.paymentRecorded', { billId: b.id, index: b.payments.length - 1 });
    return b;
  });
}

/**
 * Reverse a recorded bill payment (its Payment voucher was cancelled). The payment stays in `bill.payments`, marked
 * reversed, so payment indexes never move; the paid amount and status roll back and a Paid receipt goes back to Billed.
 * Idempotent: an already reversed payment is left alone and emits nothing.
 */
export function reverseBillPayment(billId: string, index: number, reason?: string): PurchaseBill {
  requireRole('PO', 'PH', 'AC');
  return transact((db) => {
    const b = db.bills[billId];
    if (!b || b.plant !== activePlant()) throw new NotFoundError(`Bill ${billId} not found`);
    const pay = b.payments[index];
    if (!pay) throw new NotFoundError(`Payment ${index + 1} of ${b.billNo} not found`);
    if (pay.reversed) return b;
    pay.reversed = { at: nowIso(), reason: reason?.trim() || undefined };
    if (pay.reversed.reason === undefined) delete pay.reversed.reason;
    const paid = billPaid(b);
    b.paymentStatus = billBalance(b) <= 0.001 ? 'PAID' : paid > 0.001 ? 'PART_PAID' : 'PENDING';
    if (b.paymentStatus !== 'PAID' && b.scrapReceiptId) {
      const r = db.scrapReceipts[b.scrapReceiptId];
      if (r && r.status === 'PAID') setStatus(r, 'BILLED'); // a correction, outside the forward lifecycle
    }
    emit('bill.paymentReversed', { billId: b.id, index });
    return b;
  });
}

export interface DueRow {
  billId: string;
  billNo: string;
  kind: PurchaseBill['kind'];
  rcm: boolean;
  dealerId: string;
  dealerName: string;
  date: string;
  dueDate: string;
  total: number;
  paid: number;
  balance: number;
  paymentStatus: PurchaseBill['paymentStatus'];
  bucket: DuesBucket;
  receiptId?: string;
  receiptNo?: string;
}

const dueRow = (b: PurchaseBill): DueRow => {
  const db = getDb();
  const r = b.scrapReceiptId ? db.scrapReceipts[b.scrapReceiptId] : undefined;
  return {
    billId: b.id, billNo: b.billNo, kind: b.kind, rcm: b.rcm, dealerId: b.supplierId, dealerName: dealerLabel(dealerOf(b.supplierId)), date: b.date,
    dueDate: b.dueDate, total: b.total, paid: billPaid(b), balance: billBalance(b), paymentStatus: b.paymentStatus, bucket: duesBucket(b.dueDate, today()),
    receiptId: r?.id, receiptNo: r?.receiptNo,
  };
};

/** Unpaid scrap bills, most urgent first (S-17 AC3). */
export function listDues(f: { dealerId?: string; includePaid?: boolean } = {}): DueRow[] {
  return Object.values(getDb().bills)
    .filter((b) => b.plant === activePlant() && !!b.scrapReceiptId && (f.includePaid || b.paymentStatus !== 'PAID') && (!f.dealerId || b.supplierId === f.dealerId))
    .map(dueRow)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.billNo.localeCompare(b.billNo));
}

// ─────────────────────────── S-18 receipts list ───────────────────────────
export interface ReceiptFilter {
  status?: ScrapReceiptStatus | ScrapReceiptStatus[];
  dealerId?: string;
  from?: string;
  to?: string;
  q?: string;
}

export interface ReceiptRow {
  id: string;
  receiptNo: string;
  date: string;
  inAt: string;
  vehicleNo: string;
  dealerId: string;
  dealerName: string;
  net?: number;
  acceptedKg?: number;
  value?: number;
  status: ScrapReceiptStatus;
  statusAt: string;
  ageMinutes: number;
  inStatusMinutes: number;
  stuck: boolean;
}

export function toReceiptRow(r: ScrapReceipt, at = new Date()): ReceiptRow {
  const { net } = receiptWeights(getDb(), r.id);
  return {
    id: r.id, receiptNo: r.receiptNo, date: istDate(r.inAt), inAt: r.inAt, vehicleNo: r.vehicleNo, dealerId: r.dealerId, dealerName: dealerLabel(dealerOf(r.dealerId)),
    net, acceptedKg: totalAccepted(r), value: r.totalValue, status: r.status, statusAt: r.statusAt, ageMinutes: minutesBetween(r.inAt, at),
    inStatusMinutes: minutesBetween(r.statusAt, at), stuck: isStuck(r, at),
  };
}

export function listReceipts(f: ReceiptFilter = {}): ReceiptRow[] {
  const statuses = f.status ? ([] as ScrapReceiptStatus[]).concat(f.status) : undefined;
  const q = f.q?.trim().toLowerCase();
  const at = new Date();
  return plantReceipts()
    .filter((r) => !statuses || statuses.includes(r.status))
    .filter((r) => !f.dealerId || r.dealerId === f.dealerId)
    .filter((r) => !f.from || istDate(r.inAt) >= f.from)
    .filter((r) => !f.to || istDate(r.inAt) <= f.to)
    .map((r) => toReceiptRow(r, at))
    .filter((r) => !q || `${r.receiptNo} ${r.vehicleNo} ${r.dealerName}`.toLowerCase().includes(q))
    .sort((a, b) => b.inAt.localeCompare(a.inAt));
}

export interface ReceiptDetail {
  receipt: WeighedReceipt;
  dealer: Party;
  gatePass?: GatePass;
  approvals: ApprovalItem[];
  po?: PurchaseOrder;
  grn?: Grn;
  bill?: PurchaseBill;
  settings: PlantSettings;
  stuck: boolean;
  gradeNames: Record<string, string>;
}

export function getReceipt(id: string): ReceiptDetail {
  const db = getDb();
  const r = db.scrapReceipts[id];
  if (!r || r.plant !== activePlant()) throw new NotFoundError(`Scrap receipt ${id} not found`);
  return {
    receipt: withWeights(r, db), dealer: db.parties[r.dealerId], gatePass: db.gatePasses[r.gatePassId],
    approvals: Object.values(db.approvals).filter((a) => a.refType === 'SCRAP_RECEIPT' && a.refId === r.id).sort((a, b) => a.raisedAt.localeCompare(b.raisedAt)),
    po: r.poId ? db.purchaseOrders[r.poId] : undefined, grn: r.grnId ? db.grns[r.grnId] : undefined, bill: r.billId ? db.bills[r.billId] : undefined,
    settings: settings(), stuck: isStuck(r), gradeNames: Object.fromEntries(SCRAP_GRADES.map((g) => [g, gradeName(g)])),
  };
}

export function receiptSummary() {
  const rs = plantReceipts();
  const t = today();
  const count = (s: ScrapReceiptStatus) => rs.filter((r) => r.status === s).length;
  const approvedToday = rs.filter((r) => isApproved(r) && approvedAt(r) && istDate(approvedAt(r)!) === t);
  return {
    total: rs.length,
    byStatus: Object.fromEntries((['AT_GATE', 'WEIGHED_GROSS', 'UNLOADED', 'WEIGHED_TARE', 'SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED', 'APPROVED', 'BILLED', 'PAID'] as ScrapReceiptStatus[]).map((s) => [s, count(s)])) as Record<ScrapReceiptStatus, number>,
    inProcess: rs.filter((r) => !isApproved(r)).length,
    stuck: rs.filter((r) => isStuck(r)).length,
    approvedTodayKg: approvedToday.reduce((a, r) => a + (totalAccepted(r) ?? 0), 0),
    approvedTodayValue: round2(approvedToday.reduce((a, r) => a + (r.totalValue ?? 0), 0)),
    duesBalance: round2(listDues().reduce((a, d) => a + d.balance, 0)),
  };
}

// ─────────────────────────── S-19 dealers ───────────────────────────
export interface DealerStats {
  trucks: number;
  netKg: number;
  acceptedKg: number;
  value: number;
  lastVisit?: string;
}

/** Trade in the last 90 days (inclusive), by gate-in date. */
export function dealerStats(dealerId: string, on: string = today(), days = 90): DealerStats {
  const rs = plantReceipts().filter((r) => r.dealerId === dealerId).filter((r) => {
    const d = daysBetween(istDate(r.inAt), on);
    return d >= 0 && d <= days;
  });
  return {
    trucks: rs.length,
    netKg: rs.reduce((a, r) => a + (receiptWeights(getDb(), r.id).net ?? 0), 0),
    acceptedKg: rs.reduce((a, r) => a + (totalAccepted(r) ?? 0), 0),
    value: round2(rs.reduce((a, r) => a + (isApproved(r) ? (r.totalValue ?? 0) : 0), 0)),
    lastVisit: rs.map((r) => r.inAt).sort().pop(),
  };
}

export type DealerRow = Party & { stats: DealerStats; dueBalance: number };

export function listDealers(q?: string): DealerRow[] {
  const s = q?.trim().toLowerCase();
  const dues = listDues();
  return Object.values(getDb().parties)
    .filter((p) => p.plant === activePlant() && p.type === 'supplier' && p.kind === 'SCRAP_DEALER')
    .filter((p) => !s || `${p.name} ${p.town} ${p.gstin ?? ''} ${p.mobile ?? ''}`.toLowerCase().includes(s))
    .map((p) => ({ ...p, stats: dealerStats(p.id), dueBalance: round2(dues.filter((d) => d.dealerId === p.id).reduce((a, d) => a + d.balance, 0)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface RateSeries {
  gradeId: string;
  gradeName: string;
  points: RatePoint[];
}

export function dealerDetail(id: string) {
  const p = getDb().parties[id];
  if (!p || p.plant !== activePlant()) throw new NotFoundError(`Dealer ${id} not found`);
  const series: RateSeries[] = SCRAP_GRADES.map((g) => ({ gradeId: g, gradeName: gradeName(g), points: approvedPoints(g, id).reverse() })).filter((s) => s.points.length > 0);
  return {
    dealer: p,
    stats: dealerStats(id),
    receipts: listReceipts({ dealerId: id }),
    rateHistory: series,
    dues: listDues({ dealerId: id, includePaid: true }),
  };
}

// ─────────────────────────── Documents ───────────────────────────
export function getPurchaseOrder(id: string) {
  const db = getDb();
  const po = db.purchaseOrders[id];
  if (!po || po.plant !== activePlant()) throw new NotFoundError(`PO ${id} not found`);
  const r = po.scrapReceiptId ? db.scrapReceipts[po.scrapReceiptId] : undefined;
  return { po, dealer: db.parties[po.supplierId], receipt: withWeights(r, db), grn: Object.values(db.grns).find((g) => g.poId === po.id), gradeNames: Object.fromEntries(SCRAP_GRADES.map((g) => [g, gradeName(g)])) };
}

export function getGrn(id: string) {
  const db = getDb();
  const grn = db.grns[id];
  if (!grn || grn.plant !== activePlant()) throw new NotFoundError(`GRN ${id} not found`);
  const r = grn.scrapReceiptId ? db.scrapReceipts[grn.scrapReceiptId] : undefined;
  return { grn, po: db.purchaseOrders[grn.poId], dealer: db.parties[grn.supplierId], receipt: withWeights(r, db), zoneName: db.zones[grn.zoneId]?.name ?? grn.zoneId, gradeNames: Object.fromEntries(SCRAP_GRADES.map((g) => [g, gradeName(g)])) };
}

/** Ticket 17: payment-hold state of an active-plant bill (from its latest PAYMENT_HOLD approval). */
export function billPaymentHold(billId: string): BillHoldState {
  const b = getDb().bills[billId];
  if (!b || b.plant !== activePlant()) throw new NotFoundError(`Bill ${billId} not found`);
  return billHoldState(billId);
}

export function getBill(id: string) {
  const db = getDb();
  const bill = db.bills[id];
  if (!bill || bill.plant !== activePlant()) throw new NotFoundError(`Bill ${id} not found`);
  const grn = db.grns[bill.grnId];
  return {
    bill, grn, dealer: db.parties[bill.supplierId], receipt: withWeights(bill.scrapReceiptId ? db.scrapReceipts[bill.scrapReceiptId] : undefined, db),
    gstRate: db.items[SCRAP_ITEM]?.gstRate ?? 5, hsn: db.items[SCRAP_ITEM]?.hsn ?? '3915', balance: billBalance(bill), paid: billPaid(bill),
    gradeNames: Object.fromEntries(SCRAP_GRADES.map((g) => [g, gradeName(g)])),
  };
}

export function weighSlip(receiptId: string) {
  const db = getDb();
  const r = db.scrapReceipts[receiptId];
  if (!r || r.plant !== activePlant()) throw new NotFoundError(`Scrap receipt ${receiptId} not found`);
  return { receipt: withWeights(r, db), dealer: db.parties[r.dealerId], gatePass: db.gatePasses[r.gatePassId] };
}
