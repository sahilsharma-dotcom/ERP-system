/** S-72: sales orders, quote conversion and the SALES_DISCOUNT approval. */
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { round2 } from '@/lib/gst';
import { addDays, istAt, nowIso, today } from '@/lib/time';
import { getDb, newId, transact } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import { getSettings } from '@/modules/masters/masters.service';
import { createApproval } from '@/modules/approvals/service';
import { getCustomer, SALES_ROLES } from './customers.service';
import { normaliseLines, lineLabel, type SalesLineInput } from './lines';
import { getQuote, salesDocView, type SalesDocView } from './quotes.service';
import { discountPctVsList, netRate } from './quotes.logic';
import { needsDiscountApproval } from './orders.logic';
import { liveStatus, soProgress, type SOProgress } from './soStatus.service';
import type { ApprovalItem, SalesLine, SalesOrder, SalesOrderLine, SalesOrderStatus } from '@/types';

export const SALES_DISCOUNT = 'SALES_DISCOUNT';

export interface SalesOrderInput {
  customerId: string;
  lines: SalesLineInput[];
  date?: string;
  dueDate?: string;
  quoteId?: string;
}

/** One line of the SALES_DISCOUNT approval payload. */
export interface DiscountLine {
  /** Key used in original/final values: "L1 · rPSF fibre — Solid Black". */
  key: string;
  lineId: string;
  label: string;
  qty: number;
  uom: string;
  listRate?: number;
  offeredRate: number;
  discountPct: number;
  needsApproval: boolean;
}

export interface DiscountPayload {
  soId: string;
  soNo: string;
  customerName: string;
  thresholdPct: number;
  lines: DiscountLine[];
}

function raw(id: string): SalesOrder {
  const so = getDb().salesOrders[id];
  if (!so || so.plant !== activePlant()) throw new NotFoundError(`Sales order ${id} not found`);
  return so;
}

export const getSalesOrder = (id: string): SalesOrder => raw(id);

export function listSalesOrders(f: { status?: SalesOrderStatus | SalesOrderStatus[]; customerId?: string } = {}): SalesOrder[] {
  const plant = activePlant();
  const st = f.status ? ([] as SalesOrderStatus[]).concat(f.status) : undefined;
  return Object.values(getDb().salesOrders)
    .filter((s) => s.plant === plant && (!st || st.includes(s.status)) && (!f.customerId || s.customerId === f.customerId))
    .sort((a, b) => b.soNo.localeCompare(a.soNo));
}

/** Per-line comparison against list (all lines; offending ones flagged). */
export function discountLines(lines: SalesLine[], thresholdPct: number): DiscountLine[] {
  return lines.map((l, i) => {
    const offeredRate = netRate(l.rate, l.discountPct);
    const label = lineLabel(l);
    return {
      key: `L${i + 1} · ${label}`, lineId: l.id, label, qty: l.qty, uom: l.uom, listRate: l.listRate, offeredRate,
      discountPct: discountPctVsList(l.listRate, offeredRate), needsApproval: needsDiscountApproval(l.listRate, offeredRate, thresholdPct),
    };
  });
}

const toSoLines = (lines: SalesLine[]): SalesOrderLine[] => lines.map((l) => ({ ...l, dispatchedQty: 0, invoicedQty: 0, status: 'OPEN' }));

/** Decide the SO's fate: CONFIRMED straight away, or PENDING_APPROVAL with ONE approval item (TC-S72-06/07). */
function submit(soId: string): SalesOrder {
  return transact((db) => {
    const so = db.salesOrders[soId];
    const thresholdPct = getSettings(so.plant).discountThresholdPct;
    const dl = discountLines(so.lines, thresholdPct);
    const offending = dl.filter((d) => d.needsApproval);
    if (offending.length === 0) {
      so.status = 'CONFIRMED';
      emit('so.confirmed', { soId });
      emit('so.changed', { soId });
      return so;
    }
    const customer = db.parties[so.customerId];
    const foregone = round2(offending.reduce((s, d) => s + (d.listRate! - d.offeredRate) * d.qty, 0));
    const payload: DiscountPayload = { soId, soNo: so.soNo, customerName: customer?.name ?? so.customerId, thresholdPct, lines: dl };
    const ap = createApproval({
      type: SALES_DISCOUNT, refType: 'SO', refId: soId, refNo: so.soNo,
      title: `Discount on ${so.soNo} · ${customer?.name ?? ''}`.trim(),
      keyValue: foregone, keyValueKind: 'INR', raisedBy: currentRole(), payload,
      originalValues: Object.fromEntries(offending.map((d) => [d.key, d.offeredRate])),
    });
    so.status = 'PENDING_APPROVAL';
    so.approvalId = ap.id;
    emit('so.changed', { soId });
    return so;
  });
}

export function createSalesOrder(input: SalesOrderInput): SalesOrder {
  requireRole(...SALES_ROLES);
  getCustomer(input.customerId);
  const date = input.date ?? today();
  const dueDate = input.dueDate ?? addDays(date, 7);
  if (dueDate < date) throw new ValidationError('Due date cannot be before the order date', { field: 'dueDate' });
  return transact((db) => {
    const lines = toSoLines(normaliseLines(input.lines, date, 'sol'));
    const plant = activePlant();
    const so: SalesOrder = {
      id: newId('so'), plant, soNo: docNumber.next(plant, 'SO', istAt(date, 12)), customerId: input.customerId, quoteId: input.quoteId,
      date, dueDate, status: 'DRAFT', lines, createdAt: nowIso(),
    };
    if (!so.quoteId) delete so.quoteId;
    db.salesOrders[so.id] = so;
    return submit(so.id);
  });
}

/** "Convert to SO" copies the quote lines and bag specs; the quote is linked (TC-S72-01/02). */
export function convertQuoteToSO(quoteId: string, opts: { dueDate?: string } = {}): SalesOrder {
  requireRole(...SALES_ROLES);
  const q = getQuote(quoteId);
  if (q.status !== 'ACCEPTED') throw new InvalidTransitionError(`Only an accepted quote can be converted (this one is ${q.status.toLowerCase()})`);
  if (q.soId) throw new InvalidTransitionError(`Quote ${q.quoteNo} is already converted`);
  return transact((db) => {
    const so = createSalesOrder({
      customerId: q.customerId, quoteId: q.id, dueDate: opts.dueDate,
      lines: q.lines.map((l) => ({ itemId: l.itemId, gradeId: l.gradeId, qty: l.qty, uom: l.uom, rate: l.rate, listRate: l.listRate ?? null, discountPct: l.discountPct, bagSpec: l.bagSpec })),
    });
    db.quotes[q.id].soId = so.id;
    return so;
  });
}

/** Edit a DRAFT SO (e.g. after a rejected discount) and submit it again. */
export function resubmitSalesOrder(id: string, input?: Partial<Pick<SalesOrderInput, 'lines' | 'dueDate'>>): SalesOrder {
  requireRole(...SALES_ROLES);
  const so = raw(id);
  if (so.status !== 'DRAFT') throw new InvalidTransitionError('Only a draft order can be resubmitted');
  return transact((db) => {
    const d = db.salesOrders[id];
    if (input?.lines) d.lines = toSoLines(normaliseLines(input.lines, d.date, 'sol'));
    if (input?.dueDate) d.dueDate = input.dueDate;
    delete d.rejectionReason;
    delete d.approvalId;
    return submit(id);
  });
}

// ───────────── Approval handlers (run inside the approval transaction) ─────────────

/** PH approves: optional edited offered rates (finalValues keyed by DiscountLine.key). SO → CONFIRMED. */
export function onDiscountApproved(item: ApprovalItem, finalValues?: unknown): void {
  const p = item.payload as DiscountPayload;
  transact((db) => {
    const so = db.salesOrders[p.soId];
    if (!so) throw new NotFoundError(`Sales order ${p.soNo} not found`);
    if (so.status !== 'PENDING_APPROVAL') throw new InvalidTransitionError(`${so.soNo} is no longer awaiting approval`);
    const fv = (finalValues ?? {}) as Record<string, number>;
    for (const d of p.lines) {
      const v = fv[d.key];
      if (v === undefined) continue;
      if (!(Number(v) > 0)) throw new ValidationError(`Enter a valid rate for ${d.label}`);
      const line = so.lines.find((l) => l.id === d.lineId);
      if (line) {
        line.rate = round2(Number(v));
        line.discountPct = 0;
      }
    }
    so.status = 'CONFIRMED';
    emit('so.confirmed', { soId: so.id });
    emit('so.changed', { soId: so.id });
  });
}

/** PH rejects: SO back to DRAFT with the reason (TC-S72-09). */
export function onDiscountRejected(item: ApprovalItem, reason: string): void {
  const p = item.payload as DiscountPayload;
  transact((db) => {
    const so = db.salesOrders[p.soId];
    if (!so) return;
    so.status = 'DRAFT';
    so.rejectionReason = reason;
    emit('so.changed', { soId: so.id });
  });
}

// ───────────── Views ─────────────

export interface OrderView extends SalesDocView {
  so: SalesOrder;
  quoteNo?: string;
  approval?: ApprovalItem;
  discount: DiscountLine[];
  thresholdPct: number;
  /** S-73: timeline, per-line progress and linked dispatches / invoices. */
  progress: SOProgress;
}

export function orderView(id: string): OrderView {
  const so = raw(id);
  const thresholdPct = getSettings().discountThresholdPct;
  const approval = so.approvalId ? getDb().approvals[so.approvalId] : undefined;
  const progress = soProgress(so);
  return {
    progress, so: { ...so, status: progress.status }, ...salesDocView(so.customerId, so.lines), quoteNo: so.quoteId ? getDb().quotes[so.quoteId]?.quoteNo : undefined,
    approval, discount: discountLines(so.lines, thresholdPct), thresholdPct,
  };
}

export interface OrderSummary extends SalesOrder {
  customerName: string;
  total: number;
  quoteNo?: string;
  qty: number;
}

export function listOrderSummaries(f: Parameters<typeof listSalesOrders>[0] = {}): OrderSummary[] {
  const db = getDb();
  return listSalesOrders(f).map((so) => {
    const v = salesDocView(so.customerId, so.lines);
    return {
      ...so, status: liveStatus(so), customerName: v.customer.name, total: v.totals.total, quoteNo: so.quoteId ? db.quotes[so.quoteId]?.quoteNo : undefined,
      qty: so.lines.reduce((s, l) => s + l.qty, 0),
    };
  });
}
