/**
 * S-B0 demo-ready seed: the extra rows that turn the `demo` fixture into a believable plant on day one.
 * Runs after every module's own seeds (order 90+), only for the `demo` fixture, and everything is relative to `ctx.now`.
 *
 * - demo.plm-balance (90): the PLM history logs only a subset of machines, so the plant yield read ~26 %. Re-scale the
 *   seeded (no stock, no PRO) PLM logs of every shift into one coherent flow, keeping each log's own yield.
 * - demo.today (91): the shifts of today that have started. Completed shifts are logged on every running machine; the
 *   shift in progress is logged "so far" (volume ∝ elapsed time) on every machine except the ones the demo script and
 *   the E2E journeys log live (Wash Line 2; PLM Tape Line 1, Printing 1, Cutting & Stitching 1). Bale Opening draws on
 *   the Bale Yard and Hot Wash / Spinning / Extrusion make QC-pending lots, exactly like the production seed.
 * - demo.sales (92): quotes in every state, a sales order awaiting the Plant Head's discount approval in each plant and
 *   a dispatch → invoice → gate OUT this morning at Laminators, so no sales list is empty.
 * - demo.inventory (93): two zone transfers so the transfers register is not empty.
 */
import type { SeedContext } from '@/data/seed.registry';
import { docNumber } from '@/lib/docNumber';
import { postStockMovement } from '@/lib/stock';
import { addDays, istAt, shiftFor, shiftWindow, SHIFTS } from '@/lib/time';
import { seededRandom } from '@/lib/utils';
import { getSession, setSession } from '@/store/session';
import { newId, type DbDraft } from '@/store/db';
import { yieldPct } from '@/modules/production/logic';
import { createQuote, markAccepted, markSent } from '@/modules/sales/quotes.service';
import { createSalesOrder } from '@/modules/sales/orders.service';
import { createDispatch, markSalesGatePassOut } from '@/modules/sales/dispatch.service';
import { createInvoiceFromDispatch } from '@/modules/sales/invoice.service';
import { createZoneTransfer } from '@/modules/inventory/service';
import type { Lot, PlantCode, RoleCode, ShiftCode, ShiftLog, WasteLine } from '@/types';

const MIN = 60000;

/** Machines left un-logged in the shift in progress, so the presenter (and the journeys) can log them live. */
export const LIVE_MACHINES: Record<PlantCode, string[]> = {
  PLX: ['PLX-HW-02'],
  PLM: ['PLM-TL-01', 'PLM-PR-01', 'PLM-CS-01'],
};

/** PLX stages whose output is lot-tracked (QC), as in the production seed. */
const LOT_STAGES = ['HOT_WASH', 'FIBRE_SPINNING', 'EXTRUSION'];

/** Run a service call as a given plant/role, restoring the caller's session (seeds may run logged out). */
function as<T>(plant: PlantCode, role: RoleCode, fn: () => T): T {
  const prev = getSession();
  setSession({ plant, role });
  try {
    return fn();
  } finally {
    setSession(prev);
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Scale a log's quantities by k, keeping kg balanced (output = input − waste − unaccounted). */
function scaleLog(db: DbDraft, l: ShiftLog, k: number): void {
  const big = l.input.kg * k >= 500;
  const r = (n: number) => (big ? Math.round(n) : round2(n));
  const input = big ? Math.round((l.input.kg * k) / 10) * 10 : round2(l.input.kg * k);
  const waste: WasteLine[] = l.waste.map((w) => ({ ...w, kg: r(w.kg * k) })).filter((w) => w.kg > 0);
  const unacc = r(l.unaccountedKg * k);
  const output = Math.max(0, r(input - unacc - waste.reduce((s, w) => s + w.kg, 0)));
  l.input = { ...l.input, kg: input };
  const item = db.items[l.output.itemId];
  l.output = { ...l.output, kg: output, ...(item?.uom === 'nos' && { pieces: Math.round(output / (item.kgPerUnit || 1)) }) };
  l.waste = waste;
  l.unaccountedKg = unacc;
  l.yieldPct = yieldPct(output, input);
}

// ───────────────────────────── PLM balance ─────────────────────────────

/** Share of loom fabric that is laminated before printing (the rest is printed plain). */
const LAMINATED_SHARE = 0.65;

export function buildPlmBalance(db: DbDraft, ctx: SeedContext): void {
  const rnd = seededRandom(2026_90);
  const byShift = new Map<string, ShiftLog[]>();
  for (const l of Object.values(db.shiftLogs)) {
    if (l.plant !== 'PLM' || !l.seeded || l.productionOrderId) continue;
    const k = `${l.date}|${l.shift}`;
    byShift.set(k, [...(byShift.get(k) ?? []), l]);
  }
  const keys = [...byShift.keys()].sort();
  for (const key of keys) {
    const logs = byShift.get(key)!;
    const of = (stage: string) => logs.filter((l) => l.stage === stage);
    const sumOut = (ls: ShiftLog[]) => ls.reduce((s, l) => s + l.output.kg, 0);
    // Feed each stage with the previous stage's output (split evenly over the machines that logged it).
    const feed = (stage: string, kg: number) => {
      const ls = of(stage);
      for (const l of ls) if (l.input.kg > 0) scaleLog(db, l, kg / ls.length / l.input.kg);
      return sumOut(ls);
    };
    const mix = feed('MIXING', 5200 + Math.round(rnd() * 800));
    const tape = feed('TAPE_EXTRUSION', mix || 5200);
    const fabric = feed('CIRCULAR_LOOMS', tape || 5000);
    const lam = of('LAMINATION').length ? feed('LAMINATION', fabric * LAMINATED_SHARE) : 0;
    const printed = feed('PRINTING', lam ? lam + fabric * (1 - LAMINATED_SHARE) : fabric);
    const bags = feed('CUTTING_STITCHING', printed || fabric);
    feed('BALING', bags || printed);
  }
  void ctx;
}

// ───────────────────────────── Today's shifts ─────────────────────────────

interface TodayShift {
  shift: ShiftCode;
  /** 1 = full shift; < 1 = the shift in progress, logged so far. */
  fraction: number;
  inProgress: boolean;
  /** createdAt anchor. */
  at: Date;
}

/** Shifts of today's shift date that have started by `now`. */
export function todaysShifts(now: Date): { shiftDate: string; shifts: TodayShift[] } {
  const cur = shiftFor(now);
  const out: TodayShift[] = [];
  for (const s of SHIFTS) {
    const w = shiftWindow(cur.shiftDate, s.code);
    if (w.start.getTime() > now.getTime()) continue;
    const inProgress = s.code === cur.shift;
    const elapsed = (now.getTime() - w.start.getTime()) / MIN;
    const fraction = inProgress ? Math.min(1, Math.max(0.3, elapsed / 480)) : 1;
    const at = inProgress ? new Date(now.getTime() - 12 * MIN) : new Date(Math.min(w.end.getTime() + 12 * MIN, now.getTime() - 20 * MIN));
    out.push({ shift: s.code, fraction, inProgress, at });
  }
  return { shiftDate: cur.shiftDate, shifts: out };
}

export function buildDemoToday(db: DbDraft, ctx: SeedContext): void {
  const { shiftDate, shifts } = todaysShifts(ctx.now);
  // History ends on the day before today's shift date; nothing to add when the clock is before 06:00 (shift C of
  // yesterday is in progress and already part of the history).
  if (shiftDate !== ctx.today) return;
  const yesterday = addDays(shiftDate, -1);
  const rnd = seededRandom(2026_91);
  const balePlx = { plant: 'PLX' as const, itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', uom: 'kg' };
  let baleDrawn = 0;
  const templates = Object.values(db.shiftLogs)
    .filter((l) => l.date === yesterday && l.seeded && !l.productionOrderId)
    .sort((a, b) => a.plant.localeCompare(b.plant) || a.machineId.localeCompare(b.machineId, undefined, { numeric: true }));
  for (const s of shifts) {
    for (const t of templates.filter((x) => x.shift === s.shift)) {
      const m = db.machines[t.machineId];
      if (!m || m.status !== 'RUNNING') continue; // idle / broken-down lines have not reported today
      if (s.inProgress && LIVE_MACHINES[t.plant].includes(t.machineId)) continue;
      const createdAt = new Date(s.at.getTime() - Math.floor(rnd() * 8) * MIN).toISOString();
      const log: ShiftLog = JSON.parse(JSON.stringify(t));
      log.id = newId('sl');
      log.date = shiftDate;
      log.createdAt = createdAt;
      delete log.lotId;
      scaleLog(db, log, s.fraction * (0.96 + rnd() * 0.08));
      if (s.inProgress) log.remark = 'Running total, shift in progress';
      db.shiftLogs[log.id] = log;
      if (log.plant !== 'PLX') continue;
      if (log.input.itemId === 'PET_BALES') {
        baleDrawn += log.input.kg;
        postStockMovement({ ...balePlx, qty: -log.input.kg, refType: 'SHIFT_LOG', refId: log.id, at: createdAt });
      }
      if (LOT_STAGES.includes(log.stage)) {
        const item = db.items[log.output.itemId];
        const lot: Lot = {
          id: newId('lot'), plant: 'PLX', lotNo: docNumber.next('PLX', 'LOT', new Date(createdAt)), itemId: log.output.itemId,
          ...(log.output.gradeId && { gradeId: log.output.gradeId }), qty: log.output.kg, zoneId: 'PLX-WIP', source: 'SHIFT_LOG', sourceId: log.id,
          machineId: log.machineId, shiftDate, shift: log.shift, producedAt: createdAt, qcStatus: 'PENDING', blocked: false, qcHistory: [],
        };
        db.lots[lot.id] = lot;
        log.lotId = lot.id;
        postStockMovement({ plant: 'PLX', itemId: lot.itemId, gradeId: lot.gradeId, zoneId: 'PLX-WIP', lotId: lot.id, qty: lot.qty, uom: item.uom, refType: 'SHIFT_LOG', refId: log.id, at: createdAt });
      }
    }
  }
  // Keep the Bale Yard at its story level (≈ 1.8 days of cover): today's draw was covered by a larger opening stock.
  if (baleDrawn > 0) {
    postStockMovement({ ...balePlx, qty: baleDrawn, refType: 'OPENING', refId: 'demo.opening-plx', refNo: 'Opening balance', at: istAt(addDays(ctx.today, -31), 6).toISOString() });
  }
}

// ───────────────────────────── Sales ─────────────────────────────

const CEMENT_SPEC = { widthMm: 560, lengthMm: 760, gsm: 75, colour: 'White', laminated: true, printColours: 3, artworkRef: 'ART-TCU-04' };

export function buildDemoSales(db: DbDraft, ctx: SeedContext): void {
  const has = (...ids: string[]) => ids.every((id) => db.parties[id]);
  const d = (n: number) => addDays(ctx.today, -n);
  if (has('C-06', 'C-07', 'C-08', 'C-09', 'C-01')) {
    as('PLX', 'SD', () => {
      const q1 = createQuote({ customerId: 'C-06', date: d(6), lines: [{ itemId: 'RPSF', gradeId: 'HOLLOW', qty: 8000, rate: 112 }] });
      markSent(q1.id);
      const q2 = createQuote({ customerId: 'C-07', date: d(4), lines: [{ itemId: 'RPSF', gradeId: 'HOLLOW_CONJ', qty: 3000, rate: 124 }, { itemId: 'RPSF', gradeId: 'SOLID_WHITE', qty: 2000, rate: 106 }] });
      markSent(q2.id);
      markAccepted(q2.id);
      createQuote({ customerId: 'C-09', date: d(1), lines: [{ itemId: 'RPSF', gradeId: 'SOLID_WHITE', qty: 10000, rate: 105 }] });
      const q4 = createQuote({ customerId: 'C-08', date: d(24), validUntil: d(9), lines: [{ itemId: 'RPSF', gradeId: 'HOLLOW', qty: 2500, rate: 114 }] });
      void q4; // past its validity → shows as Expired
      // A discount the Plant Head has to look at (S-73): 6.6 % below list.
      createSalesOrder({ customerId: 'C-01', date: d(0), dueDate: addDays(ctx.today, 8), lines: [{ itemId: 'RPSF', gradeId: 'SOLID_WHITE', qty: 6000, rate: 99 }] });
    });
  }
  if (has('CM-03', 'CM-04', 'CM-05')) {
    as('PLM', 'SD', () => {
      const q1 = createQuote({ customerId: 'CM-05', date: d(3), lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 40000, rate: 6.45, bagSpec: CEMENT_SPEC }] });
      markSent(q1.id);
      createQuote({ customerId: 'CM-04', date: d(0), lines: [{ itemId: 'SUGAR_BAG_50', qty: 20000, rate: 7.1 }] });
      createSalesOrder({ customerId: 'CM-04', date: d(0), dueDate: addDays(ctx.today, 5), lines: [{ itemId: 'SUGAR_BAG_50', qty: 15000, rate: 6.7 }] });
      // This morning's dispatch from the FG Godown: sugar bags, invoiced and out of the gate.
      const so = createSalesOrder({ customerId: 'CM-03', date: d(2), dueDate: addDays(ctx.today, 2), lines: [{ itemId: 'SUGAR_BAG_50', qty: 20000, rate: 7.1 }] });
      const lot = Object.values(db.lots)
        .filter((l) => l.plant === 'PLM' && l.itemId === 'SUGAR_BAG_50' && l.qcStatus === 'PASSED' && l.zoneId === 'PLM-FG_GODOWN')
        .sort((a, b) => a.producedAt.localeCompare(b.producedAt))[0];
      if (!lot || so.status !== 'CONFIRMED') return;
      const kg = 20000 * (db.items.SUGAR_BAG_50.kgPerUnit ?? 0.075);
      const dn = createDispatch({ soId: so.id, picks: [{ soLineId: so.lines[0].id, lotId: lot.id, qty: 20000 }], vehicleNo: 'UP27T4410', driverName: 'Rakesh Pal', driverMobile: '9837012345', transporter: 'Kumaon Roadlines', lrNo: 'KR/5127', tare: 6850, gross: 6850 + Math.round(kg) + 10, acceptWeightMismatch: true });
      createInvoiceFromDispatch(dn.id);
      const gpId = getDispatchGatePass(db, dn.id);
      if (gpId) as('PLM', 'GS', () => markSalesGatePassOut(gpId, { sealNo: 'SL90417' }));
    });
  }
}

const getDispatchGatePass = (db: DbDraft, dispatchId: string): string | undefined => db.dispatches[dispatchId]?.gatePassId;

// ───────────────────────────── Inventory ─────────────────────────────

export function buildDemoInventory(db: DbDraft): void {
  const fgLot = Object.values(db.lots)
    .filter((l) => l.plant === 'PLX' && l.itemId === 'RPSF' && l.gradeId === 'SOLID_WHITE' && l.zoneId === 'PLX-FG_GODOWN' && l.qcStatus === 'PASSED' && !l.blocked && !l.reservedFor)
    .sort((a, b) => b.producedAt.localeCompare(a.producedAt))[0];
  as('PLX', 'SK', () => {
    if (db.items.SCRAP_LABELS_CAPS && db.zones['PLX-WIP']) {
      try {
        createZoneTransfer({ itemId: 'SCRAP_LABELS_CAPS', fromZoneId: 'PLX-SCRAP_YARD', toZoneId: 'PLX-WIP', qty: 150, remark: 'Re-sort trial on Sorting line 2' });
      } catch {
        /* not enough in the yard: skip */
      }
    }
    if (fgLot) {
      try {
        createZoneTransfer({ itemId: 'RPSF', gradeId: 'SOLID_WHITE', lotId: fgLot.id, fromZoneId: 'PLX-FG_GODOWN', toZoneId: 'PLX-WIP', qty: 200, remark: 'Torn bales back to WIP for re-baling' });
      } catch {
        /* skip */
      }
    }
  });
}
