/**
 * Production fixtures (deterministic, relative to ctx.now):
 * - `production`: PLX Bale Yard opening stock (Clear PET 90,000 kg) + 30 days × 3 shifts × every PLX machine
 *   (Wash Line 2 runs ≈ 4 pts under target — the demo story, TC-S23-06) + lots for the last 2 days of
 *   Hot Wash / Spinning / Extrusion with QC outcomes.
 * - `laminators`: 30 days of PLM shift logs for a representative subset of machines (no stock).
 * Seeded logs carry `seeded: true`. Only Bale Opening draws Clear bales (≈ 50 t/day, posted to the ledger); the
 * opening balance is sized so the Bale Yard closes at 90,000 kg.
 */
import type { DbDraft } from '@/store/db';
import { newId } from '@/store/db';
import type { SeedContext } from '@/data/seed.registry';
import { postStockMovement } from '@/lib/stock';
import { docNumber } from '@/lib/docNumber';
import { addDays, istAt } from '@/lib/time';
import { seededRandom } from '@/lib/utils';
import type { DowntimeReason, DowntimeRow, Lot, Machine, PlantCode, ShiftCode, ShiftLog, WasteLine } from '@/types';
import { yieldPct } from './logic';

interface StageRecipe {
  input: { itemId: string; gradeId?: string; zone: string };
  output: { itemId: string; grades?: string[] };
  sellable?: string;
  sellable2?: string;
  reusable?: string;
  /** Share of the loss that is disposal (no stock). */
  disposalShare: number;
}

const PLX_RECIPES: Record<string, StageRecipe> = {
  BALE_OPENING: { input: { itemId: 'PET_BALES', gradeId: 'CLEAR', zone: 'BALE_YARD' }, output: { itemId: 'PET_OPENED' }, sellable: 'SCRAP_REJECTS', disposalShare: 0.5 },
  SORTING: { input: { itemId: 'PET_OPENED', zone: 'WIP' }, output: { itemId: 'PET_SORTED' }, sellable: 'SCRAP_LABELS_CAPS', sellable2: 'SCRAP_REJECTS', disposalShare: 0.1 },
  GRINDING: { input: { itemId: 'PET_SORTED', zone: 'WIP' }, output: { itemId: 'PET_GROUND' }, reusable: 'REUSABLE_PET', disposalShare: 0.3 },
  HOT_WASH: { input: { itemId: 'PET_GROUND', zone: 'WIP' }, output: { itemId: 'PET_FLAKES', grades: ['FLK_NATURAL'] }, sellable: 'SCRAP_LABELS_CAPS', reusable: 'REUSABLE_PET', disposalShare: 0.35 },
  DRYING: { input: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zone: 'WIP' }, output: { itemId: 'PET_FLAKES', grades: ['FLK_NATURAL'] }, reusable: 'REUSABLE_PET', disposalShare: 0.6 },
  FIBRE_SPINNING: { input: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zone: 'WIP' }, output: { itemId: 'RPSF', grades: ['SOLID_WHITE', 'HOLLOW', 'SOLID_BLACK', 'HOLLOW_CONJ'] }, sellable: 'SCRAP_FIBRE_WASTE', reusable: 'REUSABLE_PET', disposalShare: 0.1 },
  EXTRUSION: { input: { itemId: 'PET_FLAKES', gradeId: 'FLK_NATURAL', zone: 'WIP' }, output: { itemId: 'RPET_CHIPS', grades: ['CHIPS_FIBRE', 'CHIPS_BOTTLE'] }, sellable: 'SCRAP_REJECTS', reusable: 'REUSABLE_PET', disposalShare: 0.15 },
};

const PLM_RECIPES: Record<string, StageRecipe> = {
  MIXING: { input: { itemId: 'PP_RAFFIA', zone: 'RM_STORE' }, output: { itemId: 'MIX_COMPOUND' }, reusable: 'REUSABLE_PP', disposalShare: 0.4 },
  TAPE_EXTRUSION: { input: { itemId: 'MIX_COMPOUND', zone: 'WIP' }, output: { itemId: 'TAPE', grades: ['TAPE_NAT', 'TAPE_WHT'] }, sellable: 'SCRAP_TAPE_WASTE', reusable: 'REUSABLE_PP', disposalShare: 0.1 },
  CIRCULAR_LOOMS: { input: { itemId: 'TAPE', gradeId: 'TAPE_NAT', zone: 'WIP' }, output: { itemId: 'FABRIC', grades: ['FAB_24_70_NAT', 'FAB_30_80_WHT', 'FAB_36_90_YEL', 'FAB_48_120_WHT'] }, sellable: 'SCRAP_TAPE_WASTE', reusable: 'REUSABLE_PP', disposalShare: 0.1 },
  LAMINATION: { input: { itemId: 'FABRIC', gradeId: 'FAB_30_80_WHT', zone: 'WIP' }, output: { itemId: 'LAM_FABRIC' }, sellable: 'SCRAP_CUTTING', disposalShare: 0.2 },
  PRINTING: { input: { itemId: 'LAM_FABRIC', zone: 'WIP' }, output: { itemId: 'PRINTED_FABRIC' }, sellable: 'SCRAP_CUTTING', disposalShare: 0.2 },
  CUTTING_STITCHING: { input: { itemId: 'PRINTED_FABRIC', zone: 'WIP' }, output: { itemId: 'BAGS_LOOSE' }, sellable: 'SCRAP_CUTTING', sellable2: 'SCRAP_REJECTED_BAGS', disposalShare: 0.1 },
  BALING: { input: { itemId: 'BAGS_LOOSE', zone: 'WIP' }, output: { itemId: 'CEMENT_BAG_50_PRINTED' }, sellable: 'SCRAP_REJECTED_BAGS', disposalShare: 0.3 },
};

const PLM_SUBSET = ['MX-01', 'TL-01', 'CL-01', 'CL-02', 'PR-01', 'CS-01', 'BL-01'];

const SUPERVISORS: Record<PlantCode, Record<ShiftCode, string>> = {
  PLX: { A: 'Vikram Rawat', B: 'Deepak Negi', C: 'Suresh Bisht' },
  PLM: { A: 'Manoj Bhatt', B: 'Vikram Rawat', C: 'Kailash Pant' },
};

const SHIFT_END: Record<ShiftCode, number> = { A: 14, B: 22, C: 30 };
const SHIFTS: ShiftCode[] = ['A', 'B', 'C'];
const REASONS: DowntimeReason[] = ['Screen choke', 'Power cut', 'Raw material shortage', 'Mechanical breakdown', 'Changeover', 'Planned maintenance'];

/** Machines whose seeded average runs below target (the demo story), in points. */
const UNDER_TARGET: Record<string, number> = { 'PLX-HW-02': 4 };

const r10 = (n: number) => Math.round(n / 10) * 10;
const r5 = (n: number) => Math.round(n / 5) * 5;

interface GenOptions {
  plant: PlantCode;
  recipes: Record<string, StageRecipe>;
  machines: Machine[];
  seed: number;
  /** Planned kg per shift into each stage (split across its machines). Omit → capacity-based. */
  flow?: Record<string, number>;
}

function generateLogs(db: DbDraft, ctx: SeedContext, o: GenOptions): ShiftLog[] {
  const rnd = seededRandom(o.seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const out: ShiftLog[] = [];
  for (let back = 30; back >= 1; back--) {
    const date = addDays(ctx.today, -back);
    for (const shift of SHIFTS) {
      for (const m of o.machines) {
        const rec = o.recipes[m.stage];
        if (!rec) continue;
        const under = UNDER_TARGET[m.id] ?? 0;
        // Downtime: occasional, more screen chokes on the under-performing line.
        const downtime: DowntimeRow[] = [];
        const dtChance = under ? 0.35 : 0.12;
        if (rnd() < dtChance) {
          const reason: DowntimeReason = under && rnd() < 0.7 ? 'Screen choke' : pick(REASONS);
          downtime.push({ minutes: 15 + Math.floor(rnd() * 8) * 15, reason });
        }
        const dtMin = downtime.reduce((s, d) => s + d.minutes, 0);
        const util = 0.74 + rnd() * 0.18;
        const perStage = o.flow?.[m.stage] !== undefined ? o.flow[m.stage] / o.machines.filter((x) => x.stage === m.stage).length : undefined;
        const base = perStage !== undefined ? perStage * (0.9 + rnd() * 0.2) : m.capacityKgHr * util * 8;
        const inputKg = Math.max(50, r10((base * (480 - dtMin)) / 480));
        const amp = Math.min(1.5, (100 - m.targetYield) * 0.8);
        let y = m.targetYield - under + (rnd() * 2 - 1) * amp;
        if (rnd() < 0.04) y -= amp * 1.5; // a bad shift now and then
        y = Math.min(99.9, y);
        const outputKg = Math.min(inputKg, inputKg > 500 ? r5((inputKg * y) / 100) : Math.round((inputKg * y) / 100));
        const loss = inputKg - outputKg;
        const unacc = Math.min(Math.round(inputKg * 0.012), Math.round(loss * (0.02 + rnd() * 0.08)));
        let rest = loss - unacc;
        const waste: WasteLine[] = [];
        const disposal = Math.round(rest * rec.disposalShare);
        rest -= disposal;
        const reusable = rec.reusable ? Math.round(rest * 0.2) : 0;
        rest -= reusable;
        if (rec.sellable && rest > 0) {
          if (rec.sellable2) {
            const a = Math.round(rest * 0.7);
            waste.push({ type: 'SELLABLE', itemId: rec.sellable, kg: a });
            if (rest - a > 0) waste.push({ type: 'SELLABLE', itemId: rec.sellable2, kg: rest - a });
          } else waste.push({ type: 'SELLABLE', itemId: rec.sellable, kg: rest });
          rest = 0;
        }
        if (reusable > 0) waste.push({ type: 'REUSABLE', itemId: rec.reusable!, kg: reusable });
        if (disposal + rest > 0) waste.push({ type: 'DISPOSAL', kg: disposal + rest });
        const item = db.items[rec.output.itemId];
        const gradeId = rec.output.grades ? rec.output.grades[(back + SHIFTS.indexOf(shift)) % rec.output.grades.length] : undefined;
        const createdAt = new Date(istAt(date, SHIFT_END[shift]).getTime() + (5 + Math.floor(rnd() * 25)) * 60000).toISOString();
        const log: ShiftLog = {
          id: newId('sl'), plant: o.plant, date, shift, machineId: m.id, stage: m.stage,
          input: { itemId: rec.input.itemId, ...(rec.input.gradeId && { gradeId: rec.input.gradeId }), zoneId: `${o.plant}-${rec.input.zone}`, kg: inputKg },
          output: { itemId: rec.output.itemId, ...(gradeId && { gradeId }), kg: outputKg, ...(item?.uom === 'nos' && { pieces: Math.round(outputKg / (item.kgPerUnit || 1)) }) },
          waste, downtime, yieldPct: yieldPct(outputKg, inputKg), unaccountedKg: unacc, supervisor: SUPERVISORS[o.plant][shift],
          seeded: true, createdAt,
        };
        db.shiftLogs[log.id] = log;
        out.push(log);
      }
    }
  }
  return out;
}

/** Lots + stock for recent logs of lot-tracked stages, with QC outcomes. */
function seedLots(db: DbDraft, ctx: SeedContext, logs: ShiftLog[], stages: string[]): void {
  const recentFrom = addDays(ctx.today, -2);
  const recent = logs.filter((l) => l.date >= recentFrom && stages.includes(l.stage));
  const pendingKeys = new Set([`${addDays(ctx.today, -1)}|C`, `${addDays(ctx.today, -1)}|B`]);
  let holdDone = false;
  let failDone = false;
  for (const l of recent) {
    const item = db.items[l.output.itemId];
    const zoneId = `${l.plant}-WIP`;
    const qty = item.uom === 'kg' ? l.output.kg : (l.output.pieces ?? l.output.kg);
    const lot: Lot = {
      id: newId('lot'), plant: l.plant, lotNo: docNumber.next(l.plant, 'LOT', new Date(l.createdAt)), itemId: l.output.itemId,
      ...(l.output.gradeId && { gradeId: l.output.gradeId }), qty, zoneId, source: 'SHIFT_LOG', sourceId: l.id, machineId: l.machineId,
      shiftDate: l.date, shift: l.shift, producedAt: l.createdAt, qcStatus: 'PENDING', blocked: false, qcHistory: [],
    };
    db.lots[lot.id] = lot;
    l.lotId = lot.id;
    postStockMovement({ plant: l.plant, itemId: lot.itemId, gradeId: lot.gradeId, zoneId, lotId: lot.id, qty, uom: item.uom, refType: 'SHIFT_LOG', refId: l.id, at: l.createdAt });
    const decidedAt = new Date(new Date(l.createdAt).getTime() + 150 * 60000).toISOString();
    const key = `${l.date}|${l.shift}`;
    if (pendingKeys.has(key)) {
      // The latest shifts await QC, except one lot put on hold.
      if (!holdDone && l.stage === 'FIBRE_SPINNING') {
        holdDone = true;
        lot.qcStatus = 'HOLD';
        lot.blocked = true;
        lot.qcHistory.push({ decision: 'HOLD', remarks: 'Moisture above spec — re-test after 12 h', inspector: 'Pooja Joshi', at: decidedAt });
      }
      continue;
    }
    if (!failDone && l.machineId.endsWith('HW-02')) {
      failDone = true;
      lot.qcStatus = 'FAILED';
      lot.rework = true;
      lot.qcHistory.push({ decision: 'FAIL', failAction: 'REWORK', remarks: 'Black specks above limit — re-wash', inspector: 'Pooja Joshi', at: decidedAt });
      continue;
    }
    lot.qcStatus = 'PASSED';
    lot.qcHistory.push({ decision: 'PASS', remarks: '', inspector: 'Pooja Joshi', at: decidedAt });
    if (item.category === 'FG') {
      const fg = `${l.plant}-FG_GODOWN`;
      const ref = { plant: l.plant, refType: 'QC' as const, refId: lot.id, refNo: lot.lotNo, at: decidedAt };
      postStockMovement({ ...ref, itemId: lot.itemId, gradeId: lot.gradeId, zoneId, lotId: lot.id, qty: -qty, uom: item.uom });
      postStockMovement({ ...ref, itemId: lot.itemId, gradeId: lot.gradeId, zoneId: fg, lotId: lot.id, qty, uom: item.uom });
      lot.zoneId = fg;
    }
  }
}

const plantMachines = (db: DbDraft, plant: PlantCode, codes?: string[]) =>
  Object.values(db.machines)
    .filter((m) => m.plant === plant && (!codes || codes.includes(m.code)))
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

/** Planned PLX flow per shift (kg into each stage): ≈ 50 t/day of Clear bales into Bale Opening (S-43 cover ≈ 1.8 days). */
const PLX_FLOW: Record<string, number> = {
  BALE_OPENING: 16800, SORTING: 16400, GRINDING: 15600, HOT_WASH: 15200, DRYING: 12600, FIBRE_SPINNING: 9600, EXTRUSION: 2800,
};

/** Bale Yard balance after seeding (TC fixtures: Clear PET 90,000 kg). */
export const PLX_BALE_YARD_CLOSING = 90000;

export function buildProductionOpening(db: DbDraft): void {
  // A couple of lines not running right now, for the line board (S-25).
  for (const [id, status] of [['PLX-GR-03', 'IDLE'], ['PLX-DR-02', 'BREAKDOWN']] as const) if (db.machines[id]) db.machines[id] = { ...db.machines[id], status };
}

export function buildProductionHistory(db: DbDraft, ctx: SeedContext): void {
  const logs = generateLogs(db, ctx, { plant: 'PLX', recipes: PLX_RECIPES, machines: plantMachines(db, 'PLX'), seed: 2026_12, flow: PLX_FLOW });
  // Only Bale Opening draws bales from the Bale Yard. Post its consumption so the ledger is realistic, with an
  // opening balance sized so the yard closes at exactly 90,000 kg Clear.
  const baleLogs = logs.filter((l) => l.input.itemId === 'PET_BALES');
  const consumed = baleLogs.reduce((s, l) => s + l.input.kg, 0);
  const at = istAt(addDays(ctx.today, -31), 6).toISOString();
  const bale = { plant: 'PLX' as const, itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', uom: 'kg' };
  postStockMovement({ ...bale, qty: PLX_BALE_YARD_CLOSING + consumed, refType: 'OPENING', refId: 'opening-plx', refNo: 'Opening balance', at });
  for (const l of baleLogs) postStockMovement({ ...bale, qty: -l.input.kg, refType: 'SHIFT_LOG', refId: l.id, at: l.createdAt });
  seedLots(db, ctx, logs, ['HOT_WASH', 'FIBRE_SPINNING', 'EXTRUSION']);
}

export function buildLaminatorsHistory(db: DbDraft, ctx: SeedContext): void {
  generateLogs(db, ctx, { plant: 'PLM', recipes: PLM_RECIPES, machines: plantMachines(db, 'PLM', PLM_SUBSET), seed: 2026_22 });
}
