/**
 * S-61 purchase request → pre-facto PO, S-62 gate IN "Against PO" + GRN into the RM Store (QC pending).
 * Stock only through lib/stock. Scrap (post-facto) POs belong to the procurement lane; they are listed here read-only.
 */
import { getDb, newId, transact } from '@/store/db';
import { activePlant, requireRole } from '@/store/session';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { gstSplit, round2 } from '@/lib/gst';
import { postStockMovement } from '@/lib/stock';
import { nowIso, today } from '@/lib/time';
import { isValidMobile, isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { rolePerson } from '@/app/roles';
import type { GatePass, Grn, GrnLine, Item, Lot, Party, PurchaseOrder, PurchaseOrderStatus, PurchaseRequest } from '@/types';
import { checkReceipt, poStatusFor } from './logic';
import { AlreadyConvertedError, PoClosedError } from './errors';

/** Items a PLM purchase can be raised for: raw material and consumables. */
export function purchasableItems(): Item[] {
  const plant = activePlant();
  return Object.values(getDb().items)
    .filter((i) => i.plant === plant && (i.category === 'RM' || i.category === 'CONSUMABLE'))
    .sort((a, b) => (a.category === b.category ? a.name.localeCompare(b.name) : a.category === 'RM' ? -1 : 1));
}

export function listSuppliers(): Party[] {
  const plant = activePlant();
  return Object.values(getDb().parties)
    .filter((p) => p.plant === plant && p.type === 'supplier' && p.kind !== 'SCRAP_DEALER')
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ───────────────────────────── Purchase requests ─────────────────────────────

export const PR_ROLES = ['PO', 'PH', 'SK', 'SS'] as const;

export interface PRInput {
  itemId: string;
  qty: number;
  requiredBy: string;
  requestedBy?: string;
}

export function createPR(input: PRInput): PurchaseRequest {
  const role = requireRole(...PR_ROLES);
  const plant = activePlant();
  const item = getDb().items[input.itemId];
  if (!item || item.plant !== plant) throw new ValidationError('Pick an item of this plant', { field: 'itemId' });
  if (!(Number(input.qty) > 0)) throw new ValidationError('Qty must be more than 0', { field: 'qty' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.requiredBy ?? '')) throw new ValidationError('Pick the required-by date', { field: 'requiredBy' });
  if (input.requiredBy < today()) throw new ValidationError('Required-by date cannot be in the past', { field: 'requiredBy' });
  return transact((db) => {
    const pr: PurchaseRequest = {
      id: newId('pr'), plant, prNo: docNumber.next(plant, 'PR'), itemId: item.id, qty: Number(input.qty), requiredBy: input.requiredBy,
      requestedBy: input.requestedBy?.trim() || rolePerson(role), status: 'OPEN', createdAt: nowIso(),
    };
    db.purchaseRequests[pr.id] = pr;
    return pr;
  });
}

export interface PRRow extends PurchaseRequest {
  itemName: string;
  itemCode: string;
  uom: string;
  poNo?: string;
  overdue: boolean;
}

export function listPurchaseRequests(f: { status?: PurchaseRequest['status'] } = {}): PRRow[] {
  const plant = activePlant();
  const db = getDb();
  return Object.values(db.purchaseRequests)
    .filter((p) => p.plant === plant && (!f.status || p.status === f.status))
    .sort((a, b) => b.prNo.localeCompare(a.prNo))
    .map((p) => {
      const item = db.items[p.itemId];
      return {
        ...p, itemName: item?.name ?? p.itemId, itemCode: item?.code ?? '', uom: item?.uom ?? 'kg',
        poNo: p.poId ? db.purchaseOrders[p.poId]?.poNo : undefined, overdue: p.status === 'OPEN' && p.requiredBy < today(),
      };
    });
}

export interface ConvertInput {
  supplierId: string;
  rate: number;
  gstRate?: number;
  deliveryDate?: string;
  terms?: string;
}

export const DEFAULT_TERMS = 'Delivery at our Kashipur works, freight included. Payment 30 days from GRN. Material subject to our QC.';

/** S-61 AC1: one PR → one pre-facto PO (postFacto: false). */
export function convertPRtoPO(prId: string, input: ConvertInput): PurchaseOrder {
  requireRole('PO', 'PH');
  const plant = activePlant();
  return transact((db) => {
    const pr = db.purchaseRequests[prId];
    if (!pr || pr.plant !== plant) throw new NotFoundError(`Purchase request ${prId} not found`);
    if (pr.status === 'CONVERTED') throw new AlreadyConvertedError(`${pr.prNo} is already converted${pr.poId ? ` to ${db.purchaseOrders[pr.poId]?.poNo ?? 'a PO'}` : ''}`);
    const sup = db.parties[input.supplierId];
    if (!sup || sup.plant !== plant || sup.type !== 'supplier') throw new ValidationError('Pick a supplier', { field: 'supplierId' });
    if (!(Number(input.rate) > 0)) throw new ValidationError('Rate must be more than 0', { field: 'rate' });
    const item = db.items[pr.itemId];
    const gstRate = input.gstRate ?? item.gstRate;
    if (!(gstRate >= 0 && gstRate <= 28)) throw new ValidationError('GST % must be between 0 and 28', { field: 'gstRate' });
    if (input.deliveryDate && input.deliveryDate < today()) throw new ValidationError('Delivery date cannot be in the past', { field: 'deliveryDate' });
    const at = nowIso();
    const po: PurchaseOrder = {
      id: newId('po'), plant, poNo: docNumber.next(plant, 'PO'), postFacto: false, supplierId: sup.id, date: today(),
      deliveryDate: input.deliveryDate || pr.requiredBy, terms: input.terms?.trim() || DEFAULT_TERMS, status: 'OPEN',
      lines: [{ itemId: pr.itemId, qty: pr.qty, uom: item.uom, rate: round2(Number(input.rate)), gstRate, receivedQty: 0 }],
      prId: pr.id, createdAt: at,
    };
    db.purchaseOrders[po.id] = po;
    pr.status = 'CONVERTED';
    pr.poId = po.id;
    return po;
  });
}

// ───────────────────────────── Purchase orders ─────────────────────────────

export interface PoTotals {
  taxable: number;
  gst: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export function poTotals(po: PurchaseOrder): PoTotals {
  const db = getDb();
  const sup = db.parties[po.supplierId];
  const ourState = db.plants[po.plant]?.stateCode ?? '05';
  let taxable = 0, cgst = 0, sgst = 0, igst = 0;
  for (const l of po.lines) {
    const t = round2(l.qty * l.rate);
    const g = gstSplit(t, l.gstRate, sup?.stateCode ?? ourState, ourState);
    taxable += t; cgst += g.cgst; sgst += g.sgst; igst += g.igst;
  }
  const gst = round2(cgst + sgst + igst);
  return { taxable: round2(taxable), gst, cgst: round2(cgst), sgst: round2(sgst), igst: round2(igst), total: round2(taxable + gst) };
}

export interface PORow extends PurchaseOrder {
  supplierName: string;
  itemSummary: string;
  orderedQty: number;
  receivedQtyTotal: number;
  uom: string;
  value: number;
  receivedPct: number;
  prNo?: string;
}

function poRow(po: PurchaseOrder): PORow {
  const db = getDb();
  const ordered = po.lines.reduce((a, l) => a + l.qty, 0);
  const received = po.lines.reduce((a, l) => a + l.receivedQty, 0);
  const names = po.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId);
  return {
    ...po, supplierName: db.parties[po.supplierId]?.name ?? po.supplierId,
    itemSummary: names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? '—'),
    orderedQty: ordered, receivedQtyTotal: received, uom: po.lines[0]?.uom ?? 'kg', value: poTotals(po).total,
    receivedPct: ordered > 0 ? Math.min(100, Math.round((received / ordered) * 1000) / 10) : 0,
    prNo: po.prId ? db.purchaseRequests[po.prId]?.prNo : undefined,
  };
}

/** All POs of the plant (pre-facto and scrap post-facto), newest first (S-61 AC2). */
export function listPurchaseOrders(f: { status?: PurchaseOrderStatus | PurchaseOrderStatus[]; postFacto?: boolean } = {}): PORow[] {
  const plant = activePlant();
  const st = f.status ? ([] as PurchaseOrderStatus[]).concat(f.status) : undefined;
  return Object.values(getDb().purchaseOrders)
    .filter((p) => p.plant === plant && (!st || st.includes(p.status)) && (f.postFacto === undefined || p.postFacto === f.postFacto))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.poNo.localeCompare(a.poNo))
    .map(poRow);
}

export interface POView {
  po: PORow;
  supplier?: Party;
  totals: PoTotals;
  lines: (PurchaseOrder['lines'][number] & { itemName: string; itemCode: string; hsn: string; amount: number; balance: number })[];
  grns: (Grn & { qty: number })[];
  gatePasses: GatePass[];
  pr?: PurchaseRequest;
}

export function getPurchaseOrderView(id: string): POView {
  const db = getDb();
  const po = db.purchaseOrders[id];
  if (!po || po.plant !== activePlant()) throw new NotFoundError(`Purchase order ${id} not found`);
  return {
    po: poRow(po), supplier: db.parties[po.supplierId], totals: poTotals(po),
    lines: po.lines.map((l) => {
      const it = db.items[l.itemId];
      return { ...l, itemName: it?.name ?? l.itemId, itemCode: it?.code ?? '', hsn: it?.hsn ?? '', amount: round2(l.qty * l.rate), balance: Math.max(0, round2(l.qty - l.receivedQty)) };
    }),
    grns: Object.values(db.grns).filter((g) => g.poId === po.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((g) => ({ ...g, qty: g.lines.reduce((a, l) => a + l.qty, 0) })),
    gatePasses: Object.values(db.gatePasses).filter((g) => g.refType === 'PO' && g.refId === po.id),
    pr: po.prId ? db.purchaseRequests[po.prId] : undefined,
  };
}

/** S-62 AC1: POs a truck can arrive against — pre-facto, OPEN or PARTLY_RECEIVED, this plant. */
export const listOpenPosForGate = (): PORow[] => listPurchaseOrders({ status: ['OPEN', 'PARTLY_RECEIVED'], postFacto: false });

// ───────────────────────────── Gate IN against PO ─────────────────────────────

export interface TruckInPoInput {
  poId: string;
  vehicle: string;
  driverName?: string;
  driverMobile?: string;
  remarks?: string;
}

/** S-62 AC1: gate IN pass linked to the PO. No scrap receipt is created. */
export function truckInAgainstPo(input: TruckInPoInput): GatePass {
  requireRole('GS', 'PH');
  const plant = activePlant();
  const vehicleNo = normaliseVehicleNo(input.vehicle ?? '');
  if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no., e.g. UK06AB1234', { field: 'vehicle' });
  const mobile = input.driverMobile?.trim();
  if (mobile && !isValidMobile(mobile)) throw new ValidationError('Driver mobile must be 10 digits', { field: 'driverMobile' });
  return transact((db) => {
    const po = db.purchaseOrders[input.poId];
    if (!po || po.plant !== plant || po.postFacto) throw new ValidationError('Pick an open PO', { field: 'poId' });
    if (po.status === 'CLOSED') throw new PoClosedError(`${po.poNo} is closed`);
    const inside = Object.values(db.gatePasses).find((p) => p.plant === plant && p.vehicleNo === vehicleNo && p.status === 'INSIDE');
    if (inside) throw new ValidationError(`${vehicleNo} is already inside the plant (${inside.passNo})`, { field: 'vehicle' });
    const at = nowIso();
    const names = po.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId).join(', ');
    const gp: GatePass = {
      id: newId('gp'), plant, passNo: docNumber.next(plant, 'GPI'), type: 'INWARD', status: 'INSIDE', vehicleNo,
      driverName: input.driverName?.trim() || undefined, driverMobile: mobile || undefined, partyId: po.supplierId,
      refType: 'PO', refId: po.id, materialType: names, approxQty: po.lines.reduce((a, l) => a + (l.qty - l.receivedQty), 0),
      purpose: input.remarks?.trim() || undefined, inAt: at, createdAt: at,
    };
    for (const k of Object.keys(gp) as (keyof GatePass)[]) if (gp[k] === undefined) delete gp[k];
    db.gatePasses[gp.id] = gp;
    emit('gate.truckIn', { gatePassId: gp.id });
    return gp;
  });
}

export interface PoTruckRow {
  gatePass: GatePass;
  po: PORow;
  grnDone: boolean;
}

/** Trucks inside the plant against a PO (for the store keeper's receiving list). */
export function listPoTrucksInside(): PoTruckRow[] {
  const plant = activePlant();
  const db = getDb();
  return Object.values(db.gatePasses)
    .filter((g) => g.plant === plant && g.refType === 'PO' && g.status === 'INSIDE' && g.refId && db.purchaseOrders[g.refId])
    .sort((a, b) => (b.inAt ?? '').localeCompare(a.inAt ?? ''))
    .map((g) => ({ gatePass: g, po: poRow(db.purchaseOrders[g.refId!]), grnDone: Object.values(db.grns).some((x) => x.gatePassId === g.id) }));
}

// ───────────────────────────── GRN ─────────────────────────────

export interface GrnInput {
  poId: string;
  gatePassId?: string;
  lines: { itemId: string; qty: number }[];
  date?: string;
}

const zoneFor = (item: Item) => (item.category === 'CONSUMABLE' || item.defaultZone === 'STORES' ? 'STORES' : 'RM_STORE');

/**
 * S-62 AC2–3: receive against a PO. Raw material goes to the RM Store as a GRN lot with QC PENDING (blocked)
 * until S-31 passes it; consumables go to Stores, free. Over-receipt beyond +5% per line is blocked.
 */
export function createGrn(input: GrnInput): Grn {
  requireRole('SK', 'PH');
  const plant = activePlant();
  return transact((db) => {
    const po = db.purchaseOrders[input.poId];
    if (!po || po.plant !== plant) throw new NotFoundError(`Purchase order ${input.poId} not found`);
    if (po.status === 'CLOSED') throw new PoClosedError(`${po.poNo} is closed — nothing more can be received`);
    if (input.gatePassId) {
      const gp = db.gatePasses[input.gatePassId];
      if (!gp || gp.plant !== plant || gp.refType !== 'PO' || gp.refId !== po.id) throw new ValidationError('The gate pass is not for this PO');
    }
    const lines = (input.lines ?? []).filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw new ValidationError('Enter the received qty for at least one line');
    const at = nowIso();
    const grnId = newId('grn');
    const grnNo = docNumber.next(plant, 'GRN');
    const out: GrnLine[] = [];
    let anyRm = false;
    let zoneId = `${plant}-RM_STORE`;
    for (const l of lines) {
      const pl = po.lines.find((x) => x.itemId === l.itemId);
      if (!pl) throw new ValidationError(`${db.items[l.itemId]?.name ?? l.itemId} is not on ${po.poNo}`);
      checkReceipt(pl.qty, pl.receivedQty, Number(l.qty));
      const item = db.items[l.itemId];
      const isRm = item.category === 'RM';
      anyRm ||= isRm;
      const z = `${plant}-${zoneFor(item)}`;
      if (isRm) zoneId = z;
      const lotId = newId('lot');
      const lot: Lot = {
        id: lotId, plant, lotNo: docNumber.next(plant, 'LOT'), itemId: item.id, qty: Number(l.qty), zoneId: z, source: 'GRN', sourceId: grnId,
        producedAt: at, qcStatus: isRm ? 'PENDING' : 'PASSED', blocked: isRm, qcHistory: [],
      };
      db.lots[lotId] = lot;
      postStockMovement({ plant, itemId: item.id, zoneId: z, lotId, qty: Number(l.qty), uom: item.uom, refType: 'GRN', refId: grnId, refNo: grnNo, at });
      pl.receivedQty = round2(pl.receivedQty + Number(l.qty));
      out.push({ itemId: item.id, qty: Number(l.qty), rate: pl.rate, lotId, status: 'OK' });
    }
    if (!anyRm) zoneId = `${plant}-STORES`;
    const grn: Grn = {
      id: grnId, plant, grnNo, poId: po.id, supplierId: po.supplierId, zoneId, date: input.date ?? today(), lines: out,
      ...(anyRm && { qcStatus: 'PENDING' as const }), ...(input.gatePassId && { gatePassId: input.gatePassId }), createdAt: at,
    };
    db.grns[grnId] = grn;
    po.status = poStatusFor(po.lines);
    emit('grn.created', { grnId, poId: po.id });
    return grn;
  });
}

export interface GrnRow extends Grn {
  poNo: string;
  supplierName: string;
  qty: number;
  value: number;
  itemSummary: string;
}

export function listGrns(f: { poId?: string } = {}): GrnRow[] {
  const plant = activePlant();
  const db = getDb();
  return Object.values(db.grns)
    .filter((g) => g.plant === plant && !g.scrapReceiptId && (!f.poId || g.poId === f.poId) && !db.purchaseOrders[g.poId]?.postFacto)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((g) => ({
      ...g, poNo: db.purchaseOrders[g.poId]?.poNo ?? '—', supplierName: db.parties[g.supplierId]?.name ?? g.supplierId,
      qty: g.lines.reduce((a, l) => a + l.qty, 0), value: round2(g.lines.reduce((a, l) => a + l.qty * l.rate, 0)),
      itemSummary: g.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId).join(', '),
    }));
}
