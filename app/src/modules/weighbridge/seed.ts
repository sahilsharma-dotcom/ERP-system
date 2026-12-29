/**
 * Demo weigh slips (Maharishi parity, ticket 15). Runs last in the `demo` fixture (order 97) and writes straight to the
 * store, so no events fire. It makes the register consistent with the documents the other seeds wrote:
 * - every Scrap receipt with a gross weight gets its own SCRAP_RECEIPT-origin slip (open until its tare), reusing the
 *   receipt's WS number (history receipts without one get one now);
 * - every Dispatch with weights gets a Sales dispatch slip (empty truck first, loaded second) linked to it and its gate pass;
 * - every closed Scrap sale gets a Scrap sale slip whose net is the kg sold;
 * - a few third-party (Empty/Other) weighings with a fee at both plants.
 * Documents that already have a slip (made by a live flow) are skipped. All dates are relative to `ctx`.
 */
import type { SeedContext } from '@/data/seed.registry';
import { docNumber } from '@/lib/docNumber';
import { addDays, istAt, istDate } from '@/lib/time';
import { seededRandom } from '@/lib/utils';
import { newId, type DbDraft } from '@/store/db';
import type { PlantCode, RoleCode, ScrapReceipt } from '@/types';
import { slipOfDoc } from './links';
import { WEIGH_SLIP_DOC } from './service';
import type { WeighDocRef, WeighPurpose, WeighSlip } from './types';

const MIN = 60000;
const shift = (iso: string, minutes: number) => new Date(new Date(iso).getTime() + minutes * MIN).toISOString();

function put(db: DbDraft, s: WeighSlip): void {
  for (const k of Object.keys(s) as (keyof WeighSlip)[]) if (s[k] === undefined || s[k] === '') delete s[k];
  db.weighSlips ??= {};
  db.weighSlips[s.id] = s;
}

function grossBy(r: ScrapReceipt): RoleCode {
  return r.history.find((h) => h.status === 'WEIGHED_GROSS')?.by ?? 'WB';
}

function receiptSlips(db: DbDraft): void {
  const receipts = Object.values(db.scrapReceipts)
    .filter((r) => r.gross !== undefined && !slipOfDoc(db, { type: 'SCRAP_RECEIPT', id: r.id }))
    .sort((a, b) => a.inAt.localeCompare(b.inAt));
  for (const r of receipts as ScrapReceipt[]) {
    const firstAt = r.grossAt ?? shift(r.inAt, 15);
    r.weighSlipNo ??= docNumber.next(r.plant, 'WS', new Date(firstAt));
    const s: WeighSlip = {
      id: newId('ws'), plant: r.plant, slipNo: r.weighSlipNo, vehicleNo: r.vehicleNo, purpose: 'SCRAP_INWARD', partyId: r.dealerId,
      firstWeight: r.gross!, firstAt, firstBy: grossBy(r), status: 'OPEN', date: istDate(firstAt),
      gatePassId: r.gatePassId || undefined, doc: { type: 'SCRAP_RECEIPT', id: r.id }, origin: 'SCRAP_RECEIPT',
    };
    if (r.tare !== undefined) {
      const tareAt = r.tareAt ?? shift(r.inAt, 95);
      Object.assign(s, { secondWeight: r.tare, secondAt: tareAt, secondBy: 'WB', gross: r.gross, tare: r.tare, net: r.net ?? r.gross! - r.tare, grossAt: firstAt, tareAt, status: 'COMPLETE' });
    }
    put(db, s);
  }
}

/** A register slip (WBS number) to create once all are known, so numbers run in time order. */
interface Planned {
  plant: PlantCode;
  vehicleNo: string;
  purpose: WeighPurpose;
  partyId?: string;
  partyName?: string;
  /** Empty truck weight and loaded weight. */
  tare: number;
  gross: number;
  /** The first reading is the tare (outward) or the gross (inward). */
  tareFirst: boolean;
  firstAt: string;
  secondAt: string;
  doc?: WeighDocRef;
  gatePassId?: string;
  fee?: number;
  remarks?: string;
}

function dispatchPlans(db: DbDraft): Planned[] {
  return Object.values(db.dispatches)
    .filter((d) => d.tare !== undefined && d.gross !== undefined && !slipOfDoc(db, { type: 'DISPATCH', id: d.id }))
    .map((d) => ({
      plant: d.plant, vehicleNo: d.vehicleNo, purpose: 'SALES_DISPATCH' as const, partyId: d.customerId, tare: d.tare!, gross: d.gross!, tareFirst: true,
      firstAt: shift(d.createdAt, -45), secondAt: shift(d.createdAt, -10), doc: { type: 'DISPATCH' as const, id: d.id }, gatePassId: d.gatePassId,
    }));
}

function scrapSalePlans(db: DbDraft, rnd: () => number): Planned[] {
  return Object.values(db.scrapSales)
    .filter((s) => s.status === 'CLOSED' && s.vehicleNo && !slipOfDoc(db, { type: 'SCRAP_SALE', id: s.id }))
    .map((s) => {
      const tare = 5400 + Math.round(rnd() * 20) * 50;
      const kg = Math.round(s.lines.reduce((a, l) => a + l.kg, 0));
      return {
        plant: s.plant, vehicleNo: s.vehicleNo!, purpose: 'SCRAP_SALE' as const, partyId: s.buyerId, tare, gross: tare + kg, tareFirst: true,
        firstAt: shift(s.createdAt, 100), secondAt: shift(s.createdAt, 150), doc: { type: 'SCRAP_SALE' as const, id: s.id }, gatePassId: s.gatePassId,
      };
    });
}

/** Outside trucks using the plant weighbridge for a fee (generic names). */
const THIRD_PARTY: { plant: PlantCode; daysAgo: number; h: number; vehicleNo: string; partyName: string; load: string; fee: number }[] = [
  { plant: 'PLX', daysAgo: 1, h: 16, vehicleNo: 'UK06CB4417', partyName: 'Rawat Stone Crusher', load: 'Stone chips', fee: 150 },
  { plant: 'PLX', daysAgo: 4, h: 12, vehicleNo: 'UK18TB2093', partyName: 'Negi Timber Depot', load: 'Timber logs', fee: 200 },
  { plant: 'PLX', daysAgo: 9, h: 17, vehicleNo: 'UP21CT6630', partyName: 'Walk-in farmer', load: 'Paddy', fee: 100 },
  { plant: 'PLX', daysAgo: 17, h: 11, vehicleNo: 'UK06CA9182', partyName: 'Bisht Sand Suppliers', load: 'River sand', fee: 150 },
  { plant: 'PLM', daysAgo: 2, h: 15, vehicleNo: 'UK06DB3346', partyName: 'Joshi Brick Kiln', load: 'Bricks', fee: 150 },
  { plant: 'PLM', daysAgo: 12, h: 10, vehicleNo: 'UP25CM7714', partyName: 'Walk-in transporter', load: 'Empty check', fee: 100 },
];

function thirdPartyPlans(db: DbDraft, ctx: SeedContext, rnd: () => number): Planned[] {
  return THIRD_PARTY.filter((t) => db.plants[t.plant]).map((t) => {
    const tare = 5200 + Math.round(rnd() * 60) * 50;
    const gross = tare + 3000 + Math.round(rnd() * 160) * 50;
    const firstAt = istAt(addDays(ctx.today, -t.daysAgo), t.h, Math.floor(rnd() * 40)).toISOString();
    return {
      plant: t.plant, vehicleNo: t.vehicleNo, purpose: 'OTHER' as const, partyName: t.partyName, tare, gross, tareFirst: false,
      firstAt, secondAt: shift(firstAt, 25 + Math.floor(rnd() * 20)), fee: t.fee, remarks: t.load,
    };
  });
}

function registerSlips(db: DbDraft, plans: Planned[]): void {
  for (const p of [...plans].sort((a, b) => a.firstAt.localeCompare(b.firstAt))) {
    const [first, second] = p.tareFirst ? [p.tare, p.gross] : [p.gross, p.tare];
    const [grossAt, tareAt] = p.tareFirst ? [p.secondAt, p.firstAt] : [p.firstAt, p.secondAt];
    put(db, {
      id: newId('ws'), plant: p.plant, slipNo: docNumber.next(p.plant, WEIGH_SLIP_DOC, new Date(p.firstAt)), vehicleNo: p.vehicleNo, purpose: p.purpose,
      partyId: p.partyId, partyName: p.partyName, firstWeight: first, firstAt: p.firstAt, firstBy: 'WB', secondWeight: second, secondAt: p.secondAt, secondBy: 'WB',
      gross: p.gross, tare: p.tare, net: p.gross - p.tare, grossAt, tareAt, fee: p.fee, remarks: p.remarks, status: 'COMPLETE', date: istDate(p.firstAt),
      gatePassId: p.gatePassId, doc: p.doc,
    });
  }
}

export function buildWeighSlipsDemo(db: DbDraft, ctx: SeedContext): void {
  const rnd = seededRandom(2026_97);
  receiptSlips(db);
  registerSlips(db, [...dispatchPlans(db), ...scrapSalePlans(db, rnd), ...thirdPartyPlans(db, ctx, rnd)]);
}
