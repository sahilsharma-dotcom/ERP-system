/** S-76: sell scrap from the Scrap Yard — scrap invoice + SCRAP gate pass, PH approval, stock out at gate OUT. */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { consumeFifo, getStock, InsufficientStockError } from '@/lib/stock';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { istDate, nowIso, today } from '@/lib/time';
import { round2 } from '@/lib/gst';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { getItem, listItems, zoneId } from '@/modules/masters/masters.service';
import { getParty, listParties } from '@/modules/masters/parties.service';
import { createApproval } from '@/modules/approvals/service';
import { makeLine, storeInvoice } from './invoice.service';
import type { ApprovalItem, GatePass, Invoice, Party, ScrapSale } from '@/types';

export const SCRAP_SALE_ROLES = ['SK', 'SD', 'PH'] as const;
export const GATE_PASS_APPROVAL = 'GATE_PASS';

/** Buyers for the "Sell scrap" form: customers of kind SCRAP_BUYER only (TC-S76-01). */
export const listScrapBuyers = (): Party[] => listParties({ type: 'customer', kind: 'SCRAP_BUYER' });

/** Kg of an item committed to scrap sales that have not left the gate yet. */
function committedKg(itemId: string): number {
  const plant = activePlant();
  let t = 0;
  for (const s of Object.values(getDb().scrapSales)) {
    if (s.plant !== plant || (s.status !== 'PENDING_APPROVAL' && s.status !== 'APPROVED')) continue;
    for (const l of s.lines) if (l.itemId === itemId) t += l.kg;
  }
  return Math.round(t * 1000) / 1000;
}

export interface ScrapStockRow {
  itemId: string;
  name: string;
  code: string;
  hsn: string;
  gstRate: number;
  onHand: number;
  committed: number;
  available: number;
  /** Last sale rate for the item (a hint for ₹/kg). */
  lastRate?: number;
}

/** Scrap Yard balances of SCRAP items, minus kg already promised on pending passes. */
export function scrapYardStock(): ScrapStockRow[] {
  const zone = zoneId('SCRAP_YARD');
  const plant = activePlant();
  const sales = Object.values(getDb().scrapSales).filter((s) => s.plant === plant).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return listItems({ category: 'SCRAP' }).map((it) => {
    const onHand = getStock({ itemId: it.id, zoneId: zone, available: true });
    const committed = committedKg(it.id);
    const lastRate = sales.flatMap((s) => s.lines).find((l) => l.itemId === it.id)?.rate;
    return { itemId: it.id, name: it.name, code: it.code, hsn: it.hsn, gstRate: it.gstRate, onHand, committed, available: Math.max(0, Math.round((onHand - committed) * 1000) / 1000), lastRate };
  });
}

export interface ScrapSaleInput {
  buyerId: string;
  lines: { itemId: string; kg: number; rate: number }[];
  vehicleNo?: string;
  driverName?: string;
  driverMobile?: string;
  tare?: number;
  gross?: number;
}

export interface ScrapSaleResult {
  sale: ScrapSale;
  invoice: Invoice;
  gatePass: GatePass;
  approval: ApprovalItem;
}

/**
 * Creates the Scrap Invoice (/SINV/) and a SCRAP gate pass in PENDING_APPROVAL with a GATE_PASS approval
 * (TC-S76-04). No stock moves until the PH approves and the gate marks the truck OUT (TC-S76-05).
 */
export function createScrapSale(input: ScrapSaleInput): ScrapSaleResult {
  requireRole(...SCRAP_SALE_ROLES);
  const buyer = getParty(input.buyerId);
  if (buyer.plant !== activePlant() || buyer.kind !== 'SCRAP_BUYER') throw new ValidationError('Pick a scrap buyer', { field: 'buyerId' });
  const lines = (input.lines ?? []).filter((l) => l.itemId);
  if (!lines.length) throw new ValidationError('Add at least one scrap item', { field: 'lines' });
  const seen = new Set<string>();
  for (const [i, l] of lines.entries()) {
    const item = getItem(l.itemId);
    if (item.category !== 'SCRAP') throw new ValidationError(`Line ${i + 1}: only Scrap Yard items can be sold here`, { field: `lines.${i}.itemId` });
    if (seen.has(l.itemId)) throw new ValidationError(`Line ${i + 1}: ${item.name} is already on the sale`, { field: `lines.${i}.itemId` });
    seen.add(l.itemId);
    if (!(l.kg > 0)) throw new ValidationError(`Line ${i + 1}: enter the kg`, { field: `lines.${i}.kg` });
    if (!(l.rate > 0)) throw new ValidationError(`Line ${i + 1}: enter ₹/kg`, { field: `lines.${i}.rate` });
    const avail = scrapYardStock().find((r) => r.itemId === l.itemId)?.available ?? 0;
    if (l.kg > avail + 1e-6) throw new InsufficientStockError(`Only ${avail} kg of ${item.name} available in the Scrap Yard`, { available: avail, itemId: l.itemId });
  }
  let vehicleNo: string | undefined;
  if (input.vehicleNo?.trim()) {
    vehicleNo = normaliseVehicleNo(input.vehicleNo);
    if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no. (e.g. UK06AB1234)', { field: 'vehicleNo' });
  }
  if (input.driverMobile && !isValidMobile(input.driverMobile)) throw new ValidationError('Driver mobile must be 10 digits', { field: 'driverMobile' });

  return transact((db) => {
    const plant = activePlant();
    const at = nowIso();
    const id = newId('ss');
    const gpId = newId('gp');
    const invoice = storeInvoice({
      kind: 'SCRAP', customerId: buyer.id, lines: lines.map((l) => makeLine(l.itemId, undefined, l.kg, l.rate)), eway: false,
      refs: { scrapSaleId: id, gatePassId: gpId },
    });
    const kg = Math.round(lines.reduce((s, l) => s + l.kg, 0) * 1000) / 1000;
    const gatePass: GatePass = {
      id: gpId, plant, passNo: docNumber.next(plant, 'GPS', new Date(at)), type: 'SCRAP', status: 'PENDING_APPROVAL', vehicleNo,
      driverName: input.driverName?.trim() || undefined, driverMobile: input.driverMobile || undefined, partyId: buyer.id,
      refType: 'SCRAP_SALE', refId: id, materialType: lines.map((l) => db.items[l.itemId].name).join(', '), approxQty: kg,
      invoiceId: invoice.id, createdAt: at,
    };
    for (const k of Object.keys(gatePass) as (keyof GatePass)[]) if (gatePass[k] === undefined) delete gatePass[k];
    db.gatePasses[gpId] = gatePass;
    const approval = createApproval({
      type: GATE_PASS_APPROVAL, refType: 'GATE_PASS', refId: gpId, refNo: gatePass.passNo,
      title: `Scrap sale ${invoice.invoiceNo} · ${buyer.name}`, keyValue: invoice.total, keyValueKind: 'INR', raisedBy: currentRole(),
      payload: { kind: 'SCRAP_SALE', scrapSaleId: id, invoiceNo: invoice.invoiceNo, buyerName: buyer.name, kg },
    });
    gatePass.approvalId = approval.id;
    const sale: ScrapSale = {
      id, plant, buyerId: buyer.id, lines: lines.map((l) => ({ itemId: l.itemId, kg: l.kg, rate: round2(l.rate) })), invoiceId: invoice.id,
      gatePassId: gpId, approvalId: approval.id, status: 'PENDING_APPROVAL', vehicleNo, createdAt: at,
    };
    if (!sale.vehicleNo) delete sale.vehicleNo;
    db.scrapSales[id] = sale;
    if (input.tare !== undefined && input.gross !== undefined) db.kv[`sales:scrapWeigh:${id}`] = { tare: input.tare, gross: input.gross };
    emit('scrapSale.invoiced', { invoiceId: invoice.id, scrapSaleId: id });
    return { sale, invoice, gatePass, approval };
  });
}

// ───────────── Approval + gate hooks (run inside the caller's transaction) ─────────────

/** PH approved the SCRAP pass: the truck may now go out. */
export function onScrapPassApproved(gatePassId: string): void {
  transact((db) => {
    const gp = db.gatePasses[gatePassId];
    const sale = gp?.refId ? db.scrapSales[gp.refId] : undefined;
    if (sale && sale.status === 'PENDING_APPROVAL') sale.status = 'APPROVED';
  });
}

/** PH rejected: the scrap invoice is cancelled; no stock moves (TC-S76-07). */
export function onScrapPassRejected(gatePassId: string, reason?: string): void {
  transact((db) => {
    const gp = db.gatePasses[gatePassId];
    const sale = gp?.refId ? db.scrapSales[gp.refId] : undefined;
    if (!sale) return;
    sale.status = 'REJECTED';
    const inv = db.invoices[sale.invoiceId];
    if (inv && inv.status !== 'CANCELLED') {
      inv.status = 'CANCELLED';
      inv.cancelledAt = nowIso();
      if (reason) inv.cancelReason = reason;
      emit('invoice.cancelled', { invoiceId: inv.id, reason });
    }
  });
}

/** `gate.out` for a SCRAP_SALE pass: stock leaves the Scrap Yard now, and the sale closes (TC-S76-06). */
export function onScrapPassOut(gatePassId: string): void {
  transact((db) => {
    const gp = db.gatePasses[gatePassId];
    if (!gp || gp.refType !== 'SCRAP_SALE' || !gp.refId) return;
    const sale = db.scrapSales[gp.refId];
    if (!sale || sale.status === 'CLOSED') return;
    if (sale.status !== 'APPROVED') throw new InvalidTransitionError('Awaiting approval');
    const at = gp.outAt ?? nowIso();
    const zone = zoneId('SCRAP_YARD', sale.plant);
    const no = db.invoices[sale.invoiceId]?.invoiceNo ?? gp.passNo;
    for (const l of sale.lines) {
      consumeFifo({ plant: sale.plant, itemId: l.itemId, zoneId: zone, qty: l.kg, uom: 'kg', refType: 'SCRAP_SALE', refId: sale.id, refNo: no, at });
    }
    sale.status = 'CLOSED';
    if (gp.status !== 'CLOSED') gp.status = 'CLOSED';
    if (!gp.outAt) gp.outAt = at;
  });
}

// ───────────── Read ─────────────

export interface ScrapSaleRow extends ScrapSale {
  buyerName: string;
  invoiceNo: string;
  passNo: string;
  gateStatus: GatePass['status'];
  kg: number;
  taxable: number;
  total: number;
  items: string;
  outAt?: string;
}

export function listScrapSales(): ScrapSaleRow[] {
  const plant = activePlant();
  const db = getDb();
  return Object.values(db.scrapSales)
    .filter((s) => s.plant === plant)
    .map((s) => {
      const inv = db.invoices[s.invoiceId];
      const gp = db.gatePasses[s.gatePassId];
      return {
        ...s, buyerName: db.parties[s.buyerId]?.name ?? s.buyerId, invoiceNo: inv?.invoiceNo ?? '', passNo: gp?.passNo ?? '', gateStatus: gp?.status,
        kg: Math.round(s.lines.reduce((a, l) => a + l.kg, 0) * 1000) / 1000, taxable: inv?.taxable ?? 0, total: inv?.total ?? 0,
        items: s.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId).join(', '), outAt: gp?.outAt,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function scrapSaleView(id: string) {
  const s = getDb().scrapSales[id];
  if (!s || s.plant !== activePlant()) throw new NotFoundError(`Scrap sale ${id} not found`);
  const db = getDb();
  return {
    sale: s, row: listScrapSales().find((r) => r.id === id)!, buyer: getParty(s.buyerId), invoice: db.invoices[s.invoiceId], gatePass: db.gatePasses[s.gatePassId],
    approval: db.approvals[s.approvalId], lines: s.lines.map((l) => ({ ...l, name: db.items[l.itemId]?.name ?? l.itemId, code: db.items[l.itemId]?.code ?? '', amount: round2(l.kg * l.rate) })),
    weigh: db.kv[`sales:scrapWeigh:${id}`] as { tare: number; gross: number } | undefined,
  };
}

/** Taxable value of scrap invoices whose gate passes closed in the current IST month (TC-S76-08, for S-54). */
export function scrapRevenueMTD(): number {
  const plant = activePlant();
  const month = today().slice(0, 7);
  const db = getDb();
  let t = 0;
  for (const inv of Object.values(db.invoices)) {
    if (inv.plant !== plant || inv.kind !== 'SCRAP' || inv.status !== 'ACTIVE' || !inv.gatePassId) continue;
    const gp = db.gatePasses[inv.gatePassId];
    if (gp?.status !== 'CLOSED' || !gp.outAt || istDate(new Date(gp.outAt)).slice(0, 7) !== month) continue;
    t += inv.taxable;
  }
  return round2(t);
}
