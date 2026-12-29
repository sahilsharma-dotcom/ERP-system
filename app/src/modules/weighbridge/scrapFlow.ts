/**
 * The Scrap receipt's weights live only on its linked weigh slip (ticket 13, contract step after ticket 12).
 * `procurement/service.ts` recordGross/recordTare call the write helpers inside their own transaction, so a failure
 * rolls back the weighing too. Every reader of a receipt's gross/tare/net goes through `receiptWeights`/`withWeights`.
 * The slip is numbered in the plant's one weigh-slip series, WBS (PLX/WBS/26-27/0001), like register slips.
 */
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { istDate, nowIso } from '@/lib/time';
import { getDb, newId, type Db, type DbDraft } from '@/store/db';
import { currentRole } from '@/store/session';
import type { RoleCode, ScrapReceipt } from '@/types';
import { slipOfDoc } from './links';
import type { WeighSlip } from './types';

/** A Scrap receipt's weights, read from its linked weigh slip. All absent before the gross weighing. */
export interface ReceiptWeights {
  gross?: number;
  grossAt?: string;
  tare?: number;
  tareAt?: string;
  net?: number;
  /** The linked slip's number (PLX/WBS/26-27/0001). */
  weighSlipNo?: string;
  weighSlipId?: string;
}
/** A Scrap receipt with its weights from the slip: what read operations hand to screens. */
export type WeighedReceipt = ScrapReceipt & ReceiptWeights;

type AnyDb = Db | DbDraft;

export const receiptSlip = (db: AnyDb, receiptId: string): WeighSlip | undefined => slipOfDoc(db, { type: 'SCRAP_RECEIPT', id: receiptId });

/** The receipt's weights from its slip. An open slip has only the gross (its first weight). */
export function receiptWeights(db: AnyDb, receiptId: string): ReceiptWeights {
  const s = receiptSlip(db, receiptId);
  if (!s) return {};
  const w: ReceiptWeights = { weighSlipNo: s.slipNo, weighSlipId: s.id };
  if (s.status === 'COMPLETE') Object.assign(w, { gross: s.gross, grossAt: s.grossAt, tare: s.tare, tareAt: s.tareAt, net: s.net });
  else Object.assign(w, { gross: s.firstWeight, grossAt: s.firstAt });
  for (const k of Object.keys(w) as (keyof ReceiptWeights)[]) if (w[k] === undefined) delete w[k];
  return w;
}

/** The receipt joined with its slip's weights (a fresh object; the stored receipt is not changed). */
export function withWeights<R extends ScrapReceipt | undefined>(r: R, db: AnyDb = getDb()): R extends ScrapReceipt ? WeighedReceipt : undefined {
  return (r ? { ...r, ...receiptWeights(db, r.id) } : undefined) as R extends ScrapReceipt ? WeighedReceipt : undefined;
}

export interface SlipWeighing {
  kg: number;
  at?: string;
  by?: RoleCode;
}

/** Gross weighing: open the receipt's slip with the gross as its first weight. */
export function openReceiptSlip(db: DbDraft, r: ScrapReceipt, w: SlipWeighing, opts: { emit?: boolean } = {}): WeighSlip {
  const at = w.at ?? nowIso();
  const slip: WeighSlip = {
    id: newId('ws'), plant: r.plant, slipNo: docNumber.next(r.plant, 'WBS', new Date(at)), vehicleNo: r.vehicleNo,
    purpose: 'SCRAP_INWARD', partyId: r.dealerId, firstWeight: w.kg, firstAt: at, firstBy: w.by ?? currentRole(), status: 'OPEN', date: istDate(at),
    gatePassId: r.gatePassId, doc: { type: 'SCRAP_RECEIPT', id: r.id }, origin: 'SCRAP_RECEIPT',
  };
  if (!slip.gatePassId) delete slip.gatePassId;
  db.weighSlips ??= {};
  db.weighSlips[slip.id] = slip;
  if (opts.emit !== false) emit('weighSlip.started', { slipId: slip.id });
  return db.weighSlips[slip.id] as WeighSlip;
}

/**
 * Seeds and test builders: give a stored receipt its slip directly (no events, weighed by WB). Call after the receipt's
 * gatePassId is set. Consumes the next WBS number.
 */
export function seedReceiptSlip(db: DbDraft, r: ScrapReceipt, w: { gross: number; grossAt: string; tare?: number; tareAt?: string }): WeighSlip {
  const s = openReceiptSlip(db, r, { kg: w.gross, at: w.grossAt, by: 'WB' }, { emit: false });
  if (w.tare !== undefined) completeReceiptSlip(s, { kg: w.tare, at: w.tareAt ?? w.grossAt, by: 'WB' }, { emit: false });
  return s;
}

/** Tare weighing: complete the receipt's open slip. The caller has checked tare < gross. */
export function completeReceiptSlip(s: WeighSlip, w: SlipWeighing, opts: { emit?: boolean } = {}): WeighSlip {
  const at = w.at ?? nowIso();
  const gross = s.firstWeight;
  Object.assign(s, {
    secondWeight: w.kg, secondAt: at, secondBy: w.by ?? currentRole(), gross, tare: w.kg, net: gross - w.kg, grossAt: s.firstAt, tareAt: at, status: 'COMPLETE',
  } satisfies Partial<WeighSlip>);
  if (opts.emit !== false) emit('weighSlip.completed', { slipId: s.id });
  return s;
}
