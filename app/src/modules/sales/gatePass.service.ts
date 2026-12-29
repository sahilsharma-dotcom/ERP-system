/** GATE_PASS approval behaviour (S-76 AC2, shared with S-82). Runs inside the approval transaction. */
import type { ReactNode } from 'react';
import { getDb, transact } from '@/store/db';
import { currentRole } from '@/store/session';
import { emit } from '@/lib/events';
import { nowIso } from '@/lib/time';
import { round2 } from '@/lib/gst';
import type { ApprovalItem, GatePass, GatePassType } from '@/types';
import { onScrapPassApproved, onScrapPassRejected } from './scrapSale.service';

export interface GatePassHandler {
  onApprove?: (gp: GatePass, item: ApprovalItem) => void;
  onReject?: (gp: GatePass, item: ApprovalItem, reason: string) => void;
  renderDetail?: (gp: GatePass, item: ApprovalItem) => ReactNode;
}

const handlers = new Map<GatePassType, GatePassHandler>();

/** For the gate lane (RETURNABLE, S-82): type-specific behaviour on top of the generic status change. */
export const registerGatePassHandler = (type: GatePassType, h: GatePassHandler): void => void handlers.set(type, h);
export const gatePassHandler = (type: GatePassType): GatePassHandler | undefined => handlers.get(type);

export const gatePassOf = (item: ApprovalItem): GatePass | undefined => getDb().gatePasses[item.refId];

/** PH approved: pass → APPROVED (the gate may now mark it OUT); scrap sale → APPROVED. Emits `gatePass.approved`. */
export function approveGatePass(item: ApprovalItem): void {
  transact((db) => {
    const gp = db.gatePasses[item.refId];
    if (!gp) return;
    gp.status = 'APPROVED';
    gp.approvedBy = currentRole();
    if (gp.type === 'SCRAP') onScrapPassApproved(gp.id);
    handlers.get(gp.type)?.onApprove?.(gp, item);
    emit('gatePass.approved', { gatePassId: gp.id, at: nowIso() });
  });
}

/** PH rejected: pass → REJECTED; scrap sale REJECTED + scrap invoice CANCELLED. Emits `gatePass.rejected`. */
export function rejectGatePass(item: ApprovalItem, reason: string): void {
  transact((db) => {
    const gp = db.gatePasses[item.refId];
    if (!gp) return;
    gp.status = 'REJECTED';
    if (gp.type === 'SCRAP') onScrapPassRejected(gp.id, reason);
    handlers.get(gp.type)?.onReject?.(gp, item, reason);
    emit('gatePass.rejected', { gatePassId: gp.id, reason });
  });
}

/** Lines + invoice total of the scrap sale behind a SCRAP pass (approval detail panel). */
export function scrapPassInfo(scrapSaleId: string) {
  const db = getDb();
  const sale = db.scrapSales[scrapSaleId];
  if (!sale) return undefined;
  return {
    saleId: sale.id,
    total: db.invoices[sale.invoiceId]?.total,
    lines: sale.lines.map((l) => ({ itemId: l.itemId, name: db.items[l.itemId]?.name ?? l.itemId, kg: l.kg, rate: l.rate, amount: round2(l.kg * l.rate) })),
  };
}
