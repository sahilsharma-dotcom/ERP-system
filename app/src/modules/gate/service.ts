/**
 * Gate passes (S-80 … S-83): the gate dashboard, Mark OUT with a document check, returnable passes and the register.
 * Reads `db.gatePasses` directly (INWARD from procurement / packaging, OUTWARD / SCRAP from sales) so it does not
 * depend on the other lanes' APIs. Mark OUT emits `gate.out`; sales reacts to it for scrap sales (S-76 AC3).
 */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { emit } from '@/lib/events';
import { docNumber } from '@/lib/docNumber';
import { formatDate } from '@/lib/format';
import { istDate, minutesBetween, nowIso, today } from '@/lib/time';
import { isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { getDb, newId, transact, type Db } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { createApproval } from '@/modules/approvals/service';
import { receiptWeights } from '@/modules/weighbridge/scrapFlow';
import type { GatePass, GatePassStatus, GatePassType, ReturnableItem, RoleCode, ScrapReceiptStatus } from '@/types';
import { ExitBlockedError } from './errors';
import { weightHoldCheck } from '@/modules/sales/weightHold.service';

export const GATE_PASS_APPROVAL = 'GATE_PASS';
export const GATE_ROLES: RoleCode[] = ['GS', 'PH'];
export const RETURNABLE_CREATE_ROLES: RoleCode[] = ['SK', 'PH', 'SS'];
export const RETURN_ROLES: RoleCode[] = ['GS', 'SK', 'PH'];

export const TYPE_LABEL: Record<GatePassType, string> = { INWARD: 'Inward', OUTWARD: 'Outward', RETURNABLE: 'Returnable', SCRAP: 'Scrap' };
const DISPATCHABLE = ['CONFIRMED', 'IN_PRODUCTION', 'READY', 'PARTLY_DISPATCHED'];
const EXITED: GatePassStatus[] = ['CLOSED', 'OUT', 'PARTLY_RETURNED'];
const RECEIPT_FLOW: ScrapReceiptStatus[] = ['AT_GATE', 'WEIGHED_GROSS', 'UNLOADED', 'WEIGHED_TARE', 'SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED', 'APPROVED', 'BILLED', 'PAID'];

const partyKey = (id: string) => `gate.party:${id}`;
const returnsKey = (id: string) => `gate.returns:${id}`;
const plantPasses = (db: Db = getDb()): GatePass[] => Object.values(db.gatePasses).filter((p) => p.plant === activePlant());
const norm = (s: string) => s.replace(/[\s-]+/g, '').toUpperCase();

/** Party shown on a pass: the master party, else the free-text name typed on a returnable pass. */
export function partyName(gp: GatePass, db: Db = getDb()): string {
  const p = gp.partyId ? db.parties[gp.partyId] : undefined;
  if (p) return p.town ? `${p.name}, ${p.town}` : p.name;
  return (db.kv[partyKey(gp.id)] as string | undefined) ?? '—';
}

// ─────────────────────────── Linked documents ───────────────────────────
export type DocKind = 'SCRAP_RECEIPT' | 'GRN' | 'PO' | 'DISPATCH' | 'INVOICE' | 'SCRAP_INVOICE' | 'SCRAP_SALE';
export interface LinkedDoc { kind: DocKind; id: string; no: string; label: string }

export function linkedDocs(gp: GatePass, db: Db = getDb()): LinkedDoc[] {
  const out: LinkedDoc[] = [];
  const grnsOf = (pred: (g: Db['grns'][string]) => boolean) =>
    Object.values(db.grns).filter(pred).forEach((g) => out.push({ kind: 'GRN', id: g.id, no: g.grnNo, label: 'GRN' }));
  if (gp.refType === 'SCRAP_RECEIPT' && gp.refId) {
    const r = db.scrapReceipts[gp.refId];
    if (r) {
      out.push({ kind: 'SCRAP_RECEIPT', id: r.id, no: r.receiptNo, label: 'Scrap receipt' });
      if (r.grnId && db.grns[r.grnId]) out.push({ kind: 'GRN', id: r.grnId, no: db.grns[r.grnId].grnNo, label: 'GRN' });
    }
  } else if (gp.refType === 'PO' && gp.refId) {
    const po = db.purchaseOrders[gp.refId];
    if (po) out.push({ kind: 'PO', id: po.id, no: po.poNo, label: 'PO' });
    grnsOf((g) => g.gatePassId === gp.id);
  } else if (gp.refType === 'DISPATCH' && gp.refId) {
    const d = db.dispatches[gp.refId];
    if (d) out.push({ kind: 'DISPATCH', id: d.id, no: d.dnNo, label: 'Dispatch note' });
    const invId = gp.invoiceId ?? d?.invoiceId;
    const inv = invId ? db.invoices[invId] : undefined;
    if (inv) out.push({ kind: 'INVOICE', id: inv.id, no: inv.invoiceNo, label: 'Tax invoice' });
  } else if (gp.refType === 'SCRAP_SALE' && gp.refId) {
    const inv = gp.invoiceId ? db.invoices[gp.invoiceId] : undefined;
    if (inv) out.push({ kind: 'SCRAP_INVOICE', id: inv.id, no: inv.invoiceNo, label: 'Scrap invoice' });
    if (db.scrapSales[gp.refId]) out.push({ kind: 'SCRAP_SALE', id: gp.refId, no: 'Scrap sale', label: 'Scrap sale' });
  }
  return out;
}

const PRIMARY: DocKind[] = ['GRN', 'INVOICE', 'SCRAP_INVOICE', 'SCRAP_RECEIPT', 'DISPATCH', 'PO', 'SCRAP_SALE'];
export const primaryDoc = (docs: LinkedDoc[]): LinkedDoc | undefined =>
  [...docs].sort((a, b) => PRIMARY.indexOf(a.kind) - PRIMARY.indexOf(b.kind))[0];

// ─────────────────────────── S-81 exit checklist ───────────────────────────
export interface CheckItem { key: string; label: string; done: boolean; missing: string }
export interface ExitChecklist {
  /** What kind of check applies. */
  kind: 'INWARD_SCRAP' | 'INWARD_PO' | 'INWARD' | 'OUTWARD' | 'APPROVAL' | 'DONE';
  items: CheckItem[];
  checks: Record<string, boolean>;
  canExit: boolean;
  missing: string[];
  /** First reason the vehicle cannot leave ("Awaiting approval", "Invoice missing", …). */
  reason?: string;
  /** The approval state for scrap / returnable passes. */
  approval?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

function finish(kind: ExitChecklist['kind'], items: CheckItem[], extra: Partial<ExitChecklist> = {}): ExitChecklist {
  const missing = items.filter((i) => !i.done).map((i) => i.missing);
  return { kind, items, checks: Object.fromEntries(items.map((i) => [i.key, i.done])), canExit: missing.length === 0, missing, reason: missing[0], ...extra };
}

/** S-81 AC1: the checklist for one pass. `sealNo` is what the guard has typed (outward). */
export function exitChecklist(gp: GatePass, opts: { sealNo?: string } = {}): ExitChecklist {
  const db = getDb();
  if (EXITED.includes(gp.status) || gp.status === 'CANCELLED') {
    const reason = gp.status === 'CANCELLED' ? 'Pass cancelled' : 'Already out';
    return { kind: 'DONE', items: [], checks: {}, canExit: false, missing: [reason], reason };
  }
  if (gp.type === 'SCRAP' || gp.type === 'RETURNABLE') {
    const ap = gp.approvalId ? db.approvals[gp.approvalId] : undefined;
    const approval: ExitChecklist['approval'] = ap?.status ?? (gp.status === 'APPROVED' ? 'APPROVED' : gp.status === 'REJECTED' ? 'REJECTED' : 'PENDING');
    const ok = approval === 'APPROVED' && gp.status !== 'REJECTED';
    return finish('APPROVAL', [{ key: 'approved', label: 'Plant Head approval', done: ok, missing: approval === 'REJECTED' ? 'Approval rejected' : 'Awaiting approval' }], { approval });
  }
  if (gp.type === 'OUTWARD') {
    const d = gp.refType === 'DISPATCH' && gp.refId ? db.dispatches[gp.refId] : undefined;
    const invId = gp.invoiceId ?? d?.invoiceId;
    const inv = invId ? db.invoices[invId] : undefined;
    const invoiced = !!inv && inv.status !== 'CANCELLED';
    const eway = !!(gp.ewayBillNo ?? inv?.ewayBillNo);
    const seal = !!(opts.sealNo ?? gp.sealNo ?? '').trim();
    return finish('OUTWARD', [
      { key: 'invoice', label: 'Tax invoice', done: invoiced, missing: 'Invoice missing' },
      { key: 'ewayBill', label: 'E-way bill no.', done: eway, missing: 'E-way bill no. missing' },
      { key: 'seal', label: 'Seal no. entered', done: seal, missing: 'Seal no. missing' },
      ...[weightHoldCheck(gp.id)].filter((w) => !!w).map((w) => ({ key: 'weightHold', ...w })), // ticket 14
    ]);
  }
  // INWARD
  if (gp.refType === 'SCRAP_RECEIPT' && gp.refId) {
    const r = db.scrapReceipts[gp.refId];
    const tare = !!r && (receiptWeights(db, r.id).tare !== undefined || RECEIPT_FLOW.indexOf(r.status) >= RECEIPT_FLOW.indexOf('WEIGHED_TARE'));
    return finish('INWARD_SCRAP', [{ key: 'tareWeighed', label: 'Tare weighed', done: tare, missing: 'Tare not weighed' }]);
  }
  if (gp.refType === 'PO') {
    const grn = Object.values(db.grns).some((g) => g.gatePassId === gp.id);
    return finish('INWARD_PO', [{ key: 'grnPosted', label: 'GRN posted by stores', done: grn, missing: 'GRN not posted' }]);
  }
  return finish('INWARD', []);
}

// ─────────────────────────── S-80 dashboard ───────────────────────────
export interface GateCard {
  id: string;
  passNo: string;
  type: GatePassType;
  typeLabel: string;
  status: GatePassStatus;
  vehicleNo?: string;
  driverName?: string;
  partyName: string;
  materialType?: string;
  docs: LinkedDoc[];
  inAt?: string;
  outAt?: string;
  /** Minutes since IN (or since the pass was raised). */
  minutes: number;
  /** Stage of the linked receipt, e.g. WEIGHED_GROSS. */
  stage?: string;
  canExit: boolean;
  reason?: string;
  overdue: boolean;
  expectedReturn?: string;
}

export interface ExpectedEntry {
  kind: 'PO' | 'DISPATCH';
  id: string;
  docNo: string;
  type: 'INWARD' | 'OUTWARD';
  partyName: string;
  date: string;
  detail: string;
}

const isInside = (p: GatePass) =>
  p.status === 'INSIDE' || ((p.type === 'SCRAP' || p.type === 'RETURNABLE') && (p.status === 'PENDING_APPROVAL' || p.status === 'APPROVED'));
const exitedOn = (p: GatePass, day: string) => EXITED.includes(p.status) && !!p.outAt && istDate(p.outAt) === day;

export function toCard(p: GatePass, db: Db = getDb()): GateCard {
  const c = exitChecklist(p);
  const since = p.inAt ?? p.createdAt;
  const r = p.refType === 'SCRAP_RECEIPT' && p.refId ? db.scrapReceipts[p.refId] : undefined;
  return {
    id: p.id, passNo: p.passNo, type: p.type, typeLabel: TYPE_LABEL[p.type], status: p.status, vehicleNo: p.vehicleNo, driverName: p.driverName,
    partyName: partyName(p, db), materialType: p.materialType ?? p.purpose, docs: linkedDocs(p, db), inAt: p.inAt, outAt: p.outAt,
    minutes: minutesBetween(since, p.outAt ?? new Date()), stage: r?.status, canExit: c.canExit, reason: c.reason, overdue: isOverdue(p), expectedReturn: p.expectedReturn,
  };
}

/** S-80 AC1: open POs due on `date` plus dispatches planned for it, whose vehicle has not come in yet. */
export function expected(date: string = today()): ExpectedEntry[] {
  const db = getDb();
  const plant = activePlant();
  const passes = plantPasses(db);
  const pos: ExpectedEntry[] = Object.values(db.purchaseOrders)
    .filter((po) => po.plant === plant && !po.postFacto && (po.status === 'OPEN' || po.status === 'PARTLY_RECEIVED') && po.deliveryDate === date)
    .filter((po) => !passes.some((g) => g.refType === 'PO' && g.refId === po.id && istDate(g.inAt ?? g.createdAt) === date))
    .map((po) => ({
      kind: 'PO', id: po.id, docNo: po.poNo, type: 'INWARD', partyName: db.parties[po.supplierId]?.name ?? po.supplierId, date,
      detail: po.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId).join(', '),
    }));
  const sos: ExpectedEntry[] = Object.values(db.salesOrders)
    .filter((so) => so.plant === plant && DISPATCHABLE.includes(so.status) && so.dueDate === date && so.lines.some((l) => l.qty - l.dispatchedQty > 1e-9))
    .filter((so) => !Object.values(db.dispatches).some((d) => d.soId === so.id && d.date === date))
    .map((so) => ({
      kind: 'DISPATCH', id: so.id, docNo: so.soNo, type: 'OUTWARD', partyName: db.parties[so.customerId]?.name ?? so.customerId, date,
      detail: so.lines.map((l) => db.items[l.itemId]?.name ?? l.itemId).join(', '),
    }));
  return [...pos, ...sos].sort((a, b) => a.type.localeCompare(b.type) || a.docNo.localeCompare(b.docNo));
}

export interface Board { expected: ExpectedEntry[]; inside: GateCard[]; exited: GateCard[] }

/** S-80 AC1/AC2: the three tabs, optionally filtered by a partial vehicle no. ("1234"). */
export function board(q?: string): Board {
  const db = getDb();
  const day = today();
  const needle = q ? norm(q) : '';
  const hit = (p: GatePass) => !needle || norm(p.vehicleNo ?? '').includes(needle);
  const passes = plantPasses(db).filter(hit);
  const inside = passes.filter(isInside).map((p) => toCard(p, db)).sort((a, b) => b.minutes - a.minutes || a.passNo.localeCompare(b.passNo));
  const exited = passes.filter((p) => exitedOn(p, day)).map((p) => toCard(p, db)).sort((a, b) => (b.outAt ?? '').localeCompare(a.outAt ?? ''));
  const exp = expected(day).filter((e) => !needle || norm(`${e.docNo}${e.partyName}`).includes(needle));
  return { expected: exp, inside, exited };
}

export interface GateSummary {
  expected: number;
  inside: number;
  exitedToday: number;
  oldestInside: { vehicle: string; minutes: number } | null;
  overdueReturnable: number;
}

/** S-80 AC4: headline numbers for the PH side panel (S-54). */
export function summary(): GateSummary {
  const b = board();
  const oldest = b.inside[0];
  return {
    expected: b.expected.length, inside: b.inside.length, exitedToday: b.exited.length,
    oldestInside: oldest ? { vehicle: oldest.vehicleNo ?? oldest.passNo, minutes: oldest.minutes } : null,
    overdueReturnable: plantPasses().filter((p) => isOverdue(p)).length,
  };
}

// ─────────────────────────── S-81 Mark OUT ───────────────────────────
export interface PassView {
  pass: GatePass;
  card: GateCard;
  checklist: ExitChecklist;
  partyName: string;
  returns: ReturnLogEntry[];
}

function passOf(id: string, db: Db = getDb()): GatePass {
  const gp = db.gatePasses[id];
  if (!gp || gp.plant !== activePlant()) throw new NotFoundError(`Gate pass ${id} not found`);
  return gp;
}

export function passView(id: string, opts: { sealNo?: string } = {}): PassView {
  const db = getDb();
  const pass = passOf(id, db);
  return { pass, card: toCard(pass, db), checklist: exitChecklist(pass, opts), partyName: partyName(pass, db), returns: returnLog(id) };
}

/** S-81 AC2: record the out-time and close the pass (returnable passes become OUT). Emits `gate.out`. */
export function markOut(id: string, opts: { sealNo?: string; vehicleNo?: string } = {}): GatePass {
  requireRole(...GATE_ROLES);
  const gp = passOf(id);
  const seal = opts.sealNo?.trim();
  const c = exitChecklist(gp, { sealNo: seal });
  if (!c.canExit) throw new ExitBlockedError(c.missing);
  let vehicleNo: string | undefined;
  if (opts.vehicleNo?.trim()) {
    vehicleNo = normaliseVehicleNo(opts.vehicleNo);
    if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no., e.g. UK06AB1234', { field: 'vehicleNo' });
  }
  return transact((db) => {
    const p = db.gatePasses[id];
    if (seal) p.sealNo = seal;
    if (vehicleNo) p.vehicleNo = vehicleNo;
    p.outAt = nowIso();
    p.status = p.type === 'RETURNABLE' ? 'OUT' : 'CLOSED';
    db.kv[`gate.outBy:${id}`] = currentRole();
    emit('gate.out', { gatePassId: id });
    return p;
  });
}

// ─────────────────────────── S-82 returnable passes ───────────────────────────
export interface ReturnableInput {
  /** A party id from the masters, or a free-text name (repair shop). */
  party: string;
  items: { desc: string; qty: number; mark?: string }[];
  purpose: string;
  expectedReturn: string;
  vehicleNo?: string;
  driverName?: string;
}

export function createReturnable(input: ReturnableInput): GatePass {
  requireRole(...RETURNABLE_CREATE_ROLES);
  const db = getDb();
  const party = (input.party ?? '').trim();
  if (!party) throw new ValidationError('Enter the party the items go to', { field: 'party' });
  const items = input.items ?? [];
  if (!items.length) throw new ValidationError('Add at least one item', { field: 'items' });
  items.forEach((it, i) => {
    if (!it.desc?.trim()) throw new ValidationError(`Item ${i + 1}: enter a description`, { field: `items.${i}.desc` });
    if (!Number.isFinite(it.qty) || it.qty <= 0) throw new ValidationError(`Item ${i + 1}: qty must be more than 0`, { field: `items.${i}.qty` });
  });
  if (!input.purpose?.trim()) throw new ValidationError('Enter the purpose', { field: 'purpose' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expectedReturn ?? '')) throw new ValidationError('Enter the expected return date', { field: 'expectedReturn' });
  if (input.expectedReturn < today()) throw new ValidationError('Expected return date cannot be in the past', { field: 'expectedReturn' });
  let vehicleNo: string | undefined;
  if (input.vehicleNo?.trim()) {
    vehicleNo = normaliseVehicleNo(input.vehicleNo);
    if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle no., e.g. UK06AB1234', { field: 'vehicleNo' });
  }
  const master = db.parties[party] && db.parties[party].plant === activePlant() ? db.parties[party] : undefined;
  return transact((d) => {
    const plant = activePlant();
    const at = nowIso();
    const id = newId('gp');
    const gp: GatePass = {
      id, plant, passNo: docNumber.next(plant, 'GPR'), type: 'RETURNABLE', status: 'PENDING_APPROVAL',
      items: items.map((it) => ({ desc: it.desc.trim(), qty: it.qty, ...(it.mark?.trim() ? { mark: it.mark.trim() } : {}), returnedQty: 0 })),
      purpose: input.purpose.trim(), expectedReturn: input.expectedReturn, refType: 'RETURNABLE', createdAt: at,
      ...(master ? { partyId: master.id } : {}), ...(vehicleNo ? { vehicleNo } : {}), ...(input.driverName?.trim() ? { driverName: input.driverName.trim() } : {}),
    };
    if (!master) d.kv[partyKey(id)] = party;
    d.gatePasses[id] = gp;
    const name = master ? master.name : party;
    const n = gp.items!.reduce((a, x) => a + x.qty, 0);
    const ap = createApproval({
      type: GATE_PASS_APPROVAL, refType: 'GATE_PASS', refId: id, refNo: gp.passNo, title: `Returnable ${gp.passNo} · ${name}`,
      keyValue: `${n} item${n === 1 ? '' : 's'} · back by ${formatDate(input.expectedReturn)}`, keyValueKind: 'TEXT',
      payload: { kind: 'RETURNABLE', partyName: name },
    });
    d.gatePasses[id].approvalId = ap.id;
    return d.gatePasses[id];
  });
}

export interface ReturnLogEntry { at: string; by: RoleCode; index: number; desc: string; qty: number }

export const returnLog = (id: string): ReturnLogEntry[] => (getDb().kv[returnsKey(id)] as ReturnLogEntry[] | undefined) ?? [];

/** S-82 AC3: items come back (fully or partly, per item). All back → CLOSED. */
export function markReturned(id: string, returns: { index: number; qty: number }[]): GatePass {
  requireRole(...RETURN_ROLES);
  const gp = passOf(id);
  if (gp.type !== 'RETURNABLE') throw new InvalidTransitionError('Only returnable passes can be marked returned');
  if (gp.status !== 'OUT' && gp.status !== 'PARTLY_RETURNED') throw new InvalidTransitionError('The items have not gone out on this pass');
  const lines = returns.filter((r) => r.qty !== 0 || returns.length === 1);
  if (!lines.length) throw new ValidationError('Enter the qty returned');
  const items = gp.items ?? [];
  const sum = new Map<number, number>();
  for (const r of lines) {
    const it = items[r.index];
    if (!it) throw new ValidationError(`Unknown item ${r.index + 1}`);
    if (!Number.isFinite(r.qty) || r.qty <= 0) throw new ValidationError(`${it.desc}: qty returned must be more than 0`);
    const total = (sum.get(r.index) ?? 0) + r.qty;
    if (it.returnedQty + total > it.qty + 1e-9) throw new ValidationError(`${it.desc}: cannot return more than was sent (${it.qty - it.returnedQty} pending)`);
    sum.set(r.index, total);
  }
  return transact((db) => {
    const p = db.gatePasses[id];
    const at = nowIso();
    const log = [...returnLog(id)];
    for (const r of lines) {
      const it = p.items![r.index] as ReturnableItem;
      it.returnedQty = Math.round((it.returnedQty + r.qty) * 1000) / 1000;
      log.push({ at, by: currentRole(), index: r.index, desc: it.desc, qty: r.qty });
    }
    db.kv[returnsKey(id)] = log;
    p.status = p.items!.every((it) => it.returnedQty >= it.qty - 1e-9) ? 'CLOSED' : 'PARTLY_RETURNED';
    return p;
  });
}

/** S-82 AC4: out past the expected return date and not fully back. */
export function isOverdue(p: Pick<GatePass, 'type' | 'status' | 'expectedReturn'>, on: string = today()): boolean {
  return p.type === 'RETURNABLE' && (p.status === 'OUT' || p.status === 'PARTLY_RETURNED') && !!p.expectedReturn && p.expectedReturn < on;
}

export interface ReturnableRow extends GateCard {
  items: ReturnableItem[];
  purpose?: string;
  pendingQty: number;
  daysOverdue: number;
  createdAt: string;
}

export function listReturnables(): ReturnableRow[] {
  const db = getDb();
  const t = today();
  return plantPasses(db)
    .filter((p) => p.type === 'RETURNABLE')
    .map((p) => {
      const items = p.items ?? [];
      const od = isOverdue(p, t);
      return {
        ...toCard(p, db), items, purpose: p.purpose, createdAt: p.createdAt, pendingQty: items.reduce((a, i) => a + (i.qty - i.returnedQty), 0),
        daysOverdue: od && p.expectedReturn ? Math.round((Date.parse(t) - Date.parse(p.expectedReturn)) / 86400000) : 0,
      };
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.createdAt.localeCompare(a.createdAt));
}

// ─────────────────────────── S-83 register ───────────────────────────
export interface RegisterFilter {
  type?: GatePassType | '';
  status?: GatePassStatus | '';
  from?: string;
  to?: string;
  overdueOnly?: boolean;
}

export interface RegisterRow {
  id: string;
  passNo: string;
  type: GatePassType;
  typeLabel: string;
  date: string;
  vehicleNo?: string;
  partyName: string;
  doc?: LinkedDoc;
  docs: LinkedDoc[];
  inAt?: string;
  outAt?: string;
  status: GatePassStatus;
  approvedBy?: string;
  overdue: boolean;
  expectedReturn?: string;
  createdAt: string;
}

export function register(f: RegisterFilter = {}): RegisterRow[] {
  const db = getDb();
  const t = today();
  return plantPasses(db)
    .map((p): RegisterRow => {
      const docs = linkedDocs(p, db);
      return {
        id: p.id, passNo: p.passNo, type: p.type, typeLabel: TYPE_LABEL[p.type], date: istDate(p.inAt ?? p.createdAt), vehicleNo: p.vehicleNo,
        partyName: partyName(p, db), doc: primaryDoc(docs), docs, inAt: p.inAt, outAt: p.outAt, status: p.status, approvedBy: p.approvedBy,
        overdue: isOverdue(p, t), expectedReturn: p.expectedReturn, createdAt: p.createdAt,
      };
    })
    .filter((r) => !f.type || r.type === f.type)
    .filter((r) => !f.status || r.status === f.status)
    .filter((r) => !f.from || r.date >= f.from)
    .filter((r) => !f.to || r.date <= f.to)
    .filter((r) => !f.overdueOnly || r.overdue)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.passNo.localeCompare(a.passNo));
}

/** Parties a returnable pass can be sent to (suggestions; free text is allowed too). */
export function returnableParties(): { id: string; name: string }[] {
  return Object.values(getDb().parties)
    .filter((p) => p.plant === activePlant() && p.type === 'supplier')
    .map((p) => ({ id: p.id, name: p.town ? `${p.name}, ${p.town}` : p.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
