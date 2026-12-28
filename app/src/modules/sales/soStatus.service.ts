/** S-73: live sales-order status and per-line progress, derived from the linked documents. */
import { getDb, transact } from '@/store/db';
import { emit } from '@/lib/events';
import { stockBalances } from '@/lib/stock';
import { zoneId } from '@/modules/masters/masters.service';
import { lineLabel } from './lines';
import { deriveSOStatus, pendingQty, SO_FLOW, type SOLineFacts } from './fulfil.logic';
import type { Dispatch, Invoice, SalesOrder, SalesOrderLine, SalesOrderStatus } from '@/types';

/** QC-passed, unblocked FG Godown stock a line may use: free stock + stock reserved for the line. */
export function availableForLine(so: Pick<SalesOrder, 'plant'>, l: Pick<SalesOrderLine, 'id' | 'itemId' | 'gradeId'>, mtoOnlyReserved = false): number {
  const lots = getDb().lots;
  let t = 0;
  for (const b of stockBalances({ plant: so.plant, itemId: l.itemId, zoneId: zoneId('FG_GODOWN', so.plant), available: true })) {
    if ((b.gradeId ?? undefined) !== (l.gradeId ?? undefined)) continue;
    if (b.lotId && lots[b.lotId]?.qcStatus !== 'PASSED') continue;
    if (b.lotId && lots[b.lotId]?.reservedFor && lots[b.lotId].reservedFor !== l.id) continue;
    if (b.reservedFor ? b.reservedFor !== l.id : mtoOnlyReserved) continue;
    t += b.qty;
  }
  return Math.round(t * 1000) / 1000;
}

export function lineFacts(so: SalesOrder): (SOLineFacts & { lineId: string })[] {
  const db = getDb();
  return so.lines.map((l) => {
    const item = db.items[l.itemId];
    const pro = l.productionOrderId ? db.productionOrders[l.productionOrderId] : Object.values(db.productionOrders).find((p) => p.soLineId === l.id);
    const pending = pendingQty(l);
    const ready = pending <= 0 || l.status === 'READY' || availableForLine(so, l, !!item?.mto) + 1e-6 >= pending;
    return { lineId: l.id, qty: l.qty, dispatchedQty: l.dispatchedQty, invoicedQty: l.invoicedQty, ready, inProduction: pro?.status === 'IN_PROGRESS' };
  });
}

/** Status as shown on screens (TC-S73-01/02). */
export const liveStatus = (so: SalesOrder): SalesOrderStatus => deriveSOStatus(so.status, lineFacts(so));

/** Persist the derived status after a dispatch / invoice (S-73 AC3). */
export function refreshSOStatus(soId: string): SalesOrderStatus {
  return transact((db) => {
    const so = db.salesOrders[soId];
    const next = deriveSOStatus(so.status, lineFacts(so));
    if (next !== so.status) {
      so.status = next;
      emit('so.changed', { soId });
    }
    return next;
  });
}

// ───────────── Progress view (timeline + per-line table) ─────────────

export interface TimelineStep {
  status: SalesOrderStatus;
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'skipped';
  /** When the step was reached (from the linked documents), if known. */
  at?: string;
  hint?: string;
}

export interface LineProgress {
  lineId: string;
  label: string;
  uom: string;
  ordered: number;
  /** Produced against the line (MTO) or ready from stock (MTS). */
  produced: number;
  producedFromStock: boolean;
  dispatched: number;
  invoiced: number;
  pending: number;
  pct: number;
}

export interface SOProgress {
  status: SalesOrderStatus;
  steps: TimelineStep[];
  lines: LineProgress[];
  dispatches: (Dispatch & { qty: number; invoiceNo?: string; gatePassNo?: string; gateStatus?: string })[];
  invoices: Invoice[];
  dispatchedPct: number;
}

const LABEL: Record<string, string> = {
  PENDING_APPROVAL: 'Approval', CONFIRMED: 'Confirmed', IN_PRODUCTION: 'In production', READY: 'Ready',
  PARTLY_DISPATCHED: 'Partly dispatched', DISPATCHED: 'Dispatched', INVOICED: 'Invoiced',
};

export function soProgress(so: SalesOrder): SOProgress {
  const db = getDb();
  const status = liveStatus(so);
  const facts = lineFacts(so);
  const dispatches = Object.values(db.dispatches).filter((d) => d.soId === so.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const invoices = Object.values(db.invoices).filter((i) => i.soId === so.id && i.status === 'ACTIVE').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const approval = so.approvalId ? db.approvals[so.approvalId] : undefined;
  const hasMto = so.lines.some((l) => db.items[l.itemId]?.mto);
  const pros = Object.values(db.productionOrders).filter((p) => p.soId === so.id);

  const lines: LineProgress[] = so.lines.map((l, i) => {
    const mto = !!db.items[l.itemId]?.mto;
    const pending = pendingQty(l);
    const produced = mto ? (l.producedQty ?? 0) : Math.min(l.qty, l.dispatchedQty + Math.min(pending, availableForLine(so, l)));
    return {
      lineId: l.id, label: lineLabel(l), uom: l.uom, ordered: l.qty, produced, producedFromStock: !mto && facts[i].ready,
      dispatched: l.dispatchedQty, invoiced: l.invoicedQty, pending, pct: l.qty > 0 ? Math.min(100, Math.round((l.dispatchedQty / l.qty) * 1000) / 10) : 0,
    };
  });

  const idx = SO_FLOW.indexOf(status);
  const at: Partial<Record<SalesOrderStatus, string>> = {
    PENDING_APPROVAL: approval?.raisedAt, CONFIRMED: approval?.decidedAt ?? so.createdAt,
    IN_PRODUCTION: pros[0]?.createdAt, PARTLY_DISPATCHED: dispatches[0]?.createdAt,
    DISPATCHED: status === 'DISPATCHED' || status === 'INVOICED' ? dispatches[dispatches.length - 1]?.createdAt : undefined,
    INVOICED: status === 'INVOICED' ? invoices[invoices.length - 1]?.createdAt : undefined,
  };
  const steps: TimelineStep[] = SO_FLOW.map((s, i) => {
    let state: TimelineStep['state'] = idx < 0 ? 'upcoming' : i < idx ? 'done' : i === idx ? 'current' : 'upcoming';
    if (s === 'PENDING_APPROVAL' && !approval && state === 'done') state = 'skipped';
    if (s === 'IN_PRODUCTION' && !hasMto && i < idx) state = 'skipped';
    if (status === 'DRAFT') state = 'upcoming';
    if (status === 'INVOICED' && s === 'INVOICED') state = 'current';
    const hint = s === 'PENDING_APPROVAL' && state === 'skipped' ? 'Not needed' : s === 'IN_PRODUCTION' && state === 'skipped' ? 'From stock' : undefined;
    return { status: s, label: LABEL[s], state, at: state === 'done' || state === 'current' ? at[s] : undefined, hint };
  });

  const ordered = so.lines.reduce((s, l) => s + l.qty, 0);
  const dispatched = so.lines.reduce((s, l) => s + l.dispatchedQty, 0);
  return {
    status, steps, lines, invoices,
    dispatches: dispatches.map((d) => ({
      ...d, qty: d.picks.reduce((s, p) => s + p.qty, 0), invoiceNo: d.invoiceId ? db.invoices[d.invoiceId]?.invoiceNo : undefined,
      gatePassNo: db.gatePasses[d.gatePassId]?.passNo, gateStatus: db.gatePasses[d.gatePassId]?.status,
    })),
    dispatchedPct: ordered > 0 ? Math.round((dispatched / ordered) * 1000) / 10 : 0,
  };
}
