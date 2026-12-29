/**
 * The Scrap receipt's weighing creates its weigh slip (ticket 12, expand step). Subscribed to `scrap.statusChanged`
 * in register.links.ts, so it runs inside the weighing transaction: a failure rolls back the weighing too.
 * The receipt keeps its own gross/tare (still the source of truth until ticket 13); the slip mirrors them and reuses the
 * receipt's WS number, so no WBS number is used.
 */
import { docNumber } from '@/lib/docNumber';
import { emit } from '@/lib/events';
import { istDate, nowIso } from '@/lib/time';
import { newId, transact, type DbDraft } from '@/store/db';
import { currentRole } from '@/store/session';
import type { RoleCode, ScrapReceipt } from '@/types';
import { slipOfDoc } from './links';
import type { WeighSlip } from './types';

function grossBy(r: ScrapReceipt): RoleCode {
  return [...r.history].reverse().find((h) => h.status === 'WEIGHED_GROSS')?.by ?? currentRole();
}

function openSlip(db: DbDraft, r: ScrapReceipt, gross: number): WeighSlip {
  const at = r.grossAt ?? nowIso();
  const slip: WeighSlip = {
    id: newId('ws'), plant: r.plant, slipNo: r.weighSlipNo ?? docNumber.next(r.plant, 'WS', new Date(at)), vehicleNo: r.vehicleNo,
    purpose: 'SCRAP_INWARD', partyId: r.dealerId, firstWeight: gross, firstAt: at, firstBy: grossBy(r), status: 'OPEN', date: istDate(at),
    gatePassId: r.gatePassId, doc: { type: 'SCRAP_RECEIPT', id: r.id }, origin: 'SCRAP_RECEIPT',
  };
  if (!slip.gatePassId) delete slip.gatePassId;
  db.weighSlips ??= {};
  db.weighSlips[slip.id] = slip;
  emit('weighSlip.started', { slipId: slip.id });
  return db.weighSlips[slip.id] as WeighSlip;
}

function complete(s: WeighSlip, r: ScrapReceipt, gross: number, tare: number): void {
  const at = r.tareAt ?? nowIso();
  Object.assign(s, {
    secondWeight: tare, secondAt: at, secondBy: currentRole(), gross, tare, net: r.net ?? gross - tare, grossAt: s.firstAt, tareAt: at, status: 'COMPLETE',
  } satisfies Partial<WeighSlip>);
  emit('weighSlip.completed', { slipId: s.id });
}

/** On gross: open the receipt's slip. On tare: complete it (or create it complete for a receipt weighed before slips existed). */
export function onScrapWeighed(receiptId: string, status: string): void {
  if (status !== 'WEIGHED_GROSS' && status !== 'WEIGHED_TARE') return;
  transact((db) => {
    const r = db.scrapReceipts[receiptId] as ScrapReceipt | undefined;
    if (!r || r.gross === undefined) return;
    const existing = slipOfDoc(db, { type: 'SCRAP_RECEIPT', id: r.id });
    if (status === 'WEIGHED_GROSS') {
      if (!existing) openSlip(db, r, r.gross);
      return;
    }
    if (r.tare === undefined) return;
    if (!existing) complete(openSlip(db, r, r.gross), r, r.gross, r.tare);
    else if (existing.origin === 'SCRAP_RECEIPT' && existing.status === 'OPEN') complete(existing, r, r.gross, r.tare);
  });
}
