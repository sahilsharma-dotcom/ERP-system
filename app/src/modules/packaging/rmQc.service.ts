/**
 * S-31: QC on purchased raw material (non-scrap). A GRN with QC PENDING holds its RM Store lots blocked;
 * PASS releases them, FAIL marks the GRN lines REJECTED_RETURN and keeps the stock unavailable (no further flow).
 * Lives in the packaging module (built with S-62) to avoid colliding with the quality lane's lot queue.
 */
import { getDb, transact } from '@/store/db';
import { activePlant, currentRole, getSession, requireRole } from '@/store/session';
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { emit } from '@/lib/events';
import { getStock } from '@/lib/stock';
import { nowIso } from '@/lib/time';
import { rolePerson } from '@/app/roles';
import type { Grn, QcEntry, QcStatus } from '@/types';

export interface RmQcRow extends Grn {
  poNo: string;
  supplierName: string;
  vehicleNo?: string;
  qty: number;
  value: number;
  uom: string;
  items: { itemId: string; itemName: string; itemCode: string; qty: number; uom: string; lotNo?: string; available: number; status: string }[];
  lastDecision?: QcEntry;
}

function row(g: Grn): RmQcRow {
  const db = getDb();
  const items = g.lines.map((l) => {
    const it = db.items[l.itemId];
    const lot = l.lotId ? db.lots[l.lotId] : undefined;
    return {
      itemId: l.itemId, itemName: it?.name ?? l.itemId, itemCode: it?.code ?? '', qty: l.qty, uom: it?.uom ?? 'kg', lotNo: lot?.lotNo,
      available: l.lotId ? getStock({ plant: g.plant, lotId: l.lotId, available: true }) : 0, status: l.status ?? 'OK',
    };
  });
  const lots = g.lines.map((l) => (l.lotId ? db.lots[l.lotId] : undefined)).filter(Boolean);
  const hist = lots.flatMap((l) => l!.qcHistory).sort((a, b) => b.at.localeCompare(a.at));
  return {
    ...g, poNo: db.purchaseOrders[g.poId]?.poNo ?? '—', supplierName: db.parties[g.supplierId]?.name ?? g.supplierId,
    vehicleNo: g.gatePassId ? db.gatePasses[g.gatePassId]?.vehicleNo : undefined,
    qty: g.lines.reduce((a, l) => a + l.qty, 0), value: Math.round(g.lines.reduce((a, l) => a + l.qty * l.rate, 0) * 100) / 100,
    uom: items[0]?.uom ?? 'kg', items, lastDecision: hist[0],
  };
}

const rmGrns = (status: QcStatus[]) => {
  const plant = activePlant();
  return Object.values(getDb().grns).filter((g) => g.plant === plant && !g.scrapReceiptId && g.qcStatus && status.includes(g.qcStatus));
};

/** "Raw material" tab of the QC queue: RM GRNs awaiting QC, oldest first (TC-S31-01). */
export const rmQcQueue = (status: QcStatus[] = ['PENDING']): RmQcRow[] =>
  rmGrns(status).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(row);

export const rmQcRecent = (limit = 10): RmQcRow[] =>
  rmGrns(['PASSED', 'FAILED']).map(row).sort((a, b) => (b.lastDecision?.at ?? b.createdAt).localeCompare(a.lastDecision?.at ?? a.createdAt)).slice(0, limit);

export function rmQcPendingCount(): number {
  if (!getSession()) return 0;
  return rmGrns(['PENDING']).length;
}

/** TC-S31-03/04: PASS releases the RM Store stock; FAIL → lines REJECTED_RETURN, stock stays blocked. */
export function decideRmQc(grnId: string, decision: 'PASS' | 'FAIL', remarks = ''): Grn {
  const role = requireRole('QC', 'PH');
  if (decision !== 'PASS' && decision !== 'FAIL') throw new ValidationError('Choose Pass or Fail');
  const text = (remarks ?? '').trim();
  if (decision === 'FAIL' && !text) throw new ValidationError('A remark is required to fail a GRN', { field: 'remarks' });
  return transact((db) => {
    const g = db.grns[grnId];
    if (!g || g.plant !== activePlant()) throw new NotFoundError(`GRN ${grnId} not found`);
    if (g.qcStatus !== 'PENDING') throw new InvalidTransitionError(`${g.grnNo} is already ${String(g.qcStatus ?? 'accepted').toLowerCase()} — the decision is final`);
    const at = nowIso();
    const entry: QcEntry = { decision, remarks: text, inspector: rolePerson(role ?? currentRole()), at };
    for (const l of g.lines) {
      const lot = l.lotId ? db.lots[l.lotId] : undefined;
      if (lot && lot.qcStatus === 'PENDING') {
        lot.qcStatus = decision === 'PASS' ? 'PASSED' : 'FAILED';
        lot.blocked = decision !== 'PASS';
        lot.qcHistory.push(entry);
        emit('lot.qcDecided', { lotId: lot.id, decision });
      }
      if (decision === 'FAIL') l.status = 'REJECTED_RETURN';
      else l.status = 'OK';
    }
    g.qcStatus = decision === 'PASS' ? 'PASSED' : 'FAILED';
    return g;
  });
}
