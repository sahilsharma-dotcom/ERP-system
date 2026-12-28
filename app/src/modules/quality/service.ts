/** QC on production lots (S-30). Blocking is enforced by lib/stock via `lot.blocked`. */
import { getDb, transact } from '@/store/db';
import { activePlant, currentRole, getSession, requireRole } from '@/store/session';
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { getStock, postStockMovement } from '@/lib/stock';
import { emit } from '@/lib/events';
import { nowIso } from '@/lib/time';
import { rolePerson } from '@/app/roles';
import type { Lot, QcDecision, QcEntry, QcStatus } from '@/types';

export type FailAction = 'REWORK' | 'SCRAP';

export interface QcLotRow extends Lot {
  itemName: string;
  gradeName?: string;
  category: string;
  machineName?: string;
  zoneName: string;
  uom: string;
  remaining: number;
  /** Yield of the origin shift log, if any. */
  yieldPct?: number;
  targetYield?: number;
}

function row(l: Lot): QcLotRow {
  const db = getDb();
  const item = db.items[l.itemId];
  const log = l.source === 'SHIFT_LOG' ? db.shiftLogs[l.sourceId] : undefined;
  const m = l.machineId ? db.machines[l.machineId] : undefined;
  return {
    ...l, itemName: item?.name ?? l.itemId, gradeName: l.gradeId ? db.grades[l.gradeId]?.name : undefined, category: item?.category ?? '',
    machineName: m?.name, zoneName: db.zones[l.zoneId]?.name ?? l.zoneId, uom: item?.uom ?? 'kg',
    remaining: getStock({ plant: l.plant, lotId: l.id }), yieldPct: log?.yieldPct, targetYield: m?.targetYield,
  };
}

const productionLots = (status: QcStatus[]) => {
  const plant = activePlant();
  return Object.values(getDb().lots).filter((l) => l.plant === plant && l.source === 'SHIFT_LOG' && status.includes(l.qcStatus));
};

/** "QC Pending" queue: oldest first (S-30 AC1). */
export const qcQueue = (status: QcStatus[] = ['PENDING']): QcLotRow[] =>
  productionLots(status).sort((a, b) => a.producedAt.localeCompare(b.producedAt) || a.lotNo.localeCompare(b.lotNo)).map(row);

/** Nav badge count (no session → 0). */
export function pendingCount(): number {
  if (!getSession()) return 0;
  return productionLots(['PENDING']).length;
}

/** Most recent decisions, newest first. */
export function recentDecisions(limit = 20): (QcLotRow & { last: QcEntry })[] {
  const plant = activePlant();
  return Object.values(getDb().lots)
    .filter((l) => l.plant === plant && l.qcHistory.length > 0)
    .map((l) => ({ ...row(l), last: l.qcHistory[l.qcHistory.length - 1] }))
    .sort((a, b) => b.last.at.localeCompare(a.last.at))
    .slice(0, limit);
}

const STATUS_FOR: Record<QcDecision, QcStatus> = { PASS: 'PASSED', FAIL: 'FAILED', HOLD: 'HOLD' };

/**
 * Pass / Fail / Hold a lot (S-30 AC2–6). PASS on a finished good moves it WIP → FG Godown.
 * FAIL needs an action: REWORK (stays in WIP, flagged) or SCRAP (qty to the Scrap Yard as the scrap item).
 * PASSED and FAILED are final; HOLD can be changed to PASS or FAIL.
 */
export function qcDecide(lotId: string, decision: QcDecision, remarks: string, failAction?: FailAction): Lot {
  const role = requireRole('QC', 'PH');
  if (!['PASS', 'FAIL', 'HOLD'].includes(decision)) throw new ValidationError('Unknown QC decision');
  const text = (remarks ?? '').trim();
  if (decision !== 'PASS' && !text) throw new ValidationError(`A remark is required to ${decision === 'FAIL' ? 'fail' : 'hold'} a lot`);
  if (decision === 'FAIL' && failAction !== 'REWORK' && failAction !== 'SCRAP') throw new ValidationError('Choose Rework or Scrap for a failed lot');

  return transact((db) => {
    const lot = db.lots[lotId];
    if (!lot || lot.plant !== activePlant()) throw new NotFoundError(`Lot ${lotId} not found`);
    if (lot.qcStatus !== 'PENDING' && lot.qcStatus !== 'HOLD') throw new InvalidTransitionError(`Lot ${lot.lotNo} is already ${lot.qcStatus.toLowerCase()} — the decision is final`);
    if (lot.qcStatus === 'HOLD' && decision === 'HOLD') throw new InvalidTransitionError(`Lot ${lot.lotNo} is already on hold`);

    const at = nowIso();
    const item = db.items[lot.itemId];
    const ref = { plant: lot.plant, refType: 'QC' as const, refId: lot.id, refNo: lot.lotNo, at };
    const entry: QcEntry = { decision, remarks: text, inspector: rolePerson(role ?? currentRole()), at, ...(decision === 'FAIL' && { failAction }) };

    lot.qcStatus = STATUS_FOR[decision];
    lot.blocked = decision === 'HOLD';

    if (decision === 'PASS' && item?.category === 'FG') {
      const fg = `${lot.plant}-FG_GODOWN`;
      const qty = getStock({ plant: lot.plant, lotId: lot.id, zoneId: lot.zoneId });
      if (lot.zoneId !== fg && qty > 0) {
        postStockMovement({ ...ref, itemId: lot.itemId, gradeId: lot.gradeId, zoneId: lot.zoneId, lotId: lot.id, qty: -qty, uom: item.uom });
        postStockMovement({ ...ref, itemId: lot.itemId, gradeId: lot.gradeId, zoneId: fg, lotId: lot.id, qty, uom: item.uom });
      }
      lot.zoneId = fg;
    }
    if (decision === 'FAIL' && failAction === 'REWORK') lot.rework = true;
    if (decision === 'FAIL' && failAction === 'SCRAP') {
      const scrapId = item?.scrapItemId;
      if (!scrapId || !db.items[scrapId]) throw new ValidationError(`${item?.name ?? 'This item'} has no scrap item configured`);
      const yard = `${lot.plant}-SCRAP_YARD`;
      const qty = getStock({ plant: lot.plant, lotId: lot.id, zoneId: lot.zoneId });
      if (qty > 0) {
        const kg = item.uom === 'kg' ? qty : Math.round(qty * (item.kgPerUnit ?? 1) * 1000) / 1000;
        postStockMovement({ ...ref, itemId: lot.itemId, gradeId: lot.gradeId, zoneId: lot.zoneId, lotId: lot.id, qty: -qty, uom: item.uom });
        postStockMovement({ ...ref, itemId: scrapId, zoneId: yard, qty: kg, uom: 'kg' });
      }
      lot.zoneId = yard;
    }
    lot.qcHistory.push(entry);
    emit('lot.qcDecided', { lotId: lot.id, decision });
    return lot;
  });
}
