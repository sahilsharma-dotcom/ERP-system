/**
 * Gate lane seeds: returnable passes (out for repair, partly back, overdue, closed) and, in `demo`, a pending
 * returnable for the PH inbox, an approved one waiting at the gate and a little outward history.
 * All dates relative to ctx.now; deterministic.
 */
import { docNumber } from '@/lib/docNumber';
import { addDays, istAt } from '@/lib/time';
import { newId, type DbDraft } from '@/store/db';
import type { ApprovalItem, GatePass, PlantCode, ReturnableItem, RoleCode } from '@/types';
import type { SeedContext } from '@/data/seed.registry';

interface RtSeed {
  party: string;
  items: [desc: string, qty: number, mark: string | undefined, back: number][];
  purpose: string;
  outDaysAgo?: number;
  backInDays: number;
  vehicle?: string;
  status: GatePass['status'];
}

function addReturnable(db: DbDraft, ctx: SeedContext, plant: PlantCode, s: RtSeed): GatePass {
  const id = newId('gp');
  const raisedDay = addDays(ctx.today, -((s.outDaysAgo ?? 0) + 1));
  const createdAt = s.outDaysAgo === undefined ? new Date(ctx.now.getTime() - 50 * 60000).toISOString() : istAt(raisedDay, 15, 20).toISOString();
  const items: ReturnableItem[] = s.items.map(([desc, qty, mark, back]) => ({ desc, qty, ...(mark ? { mark } : {}), returnedQty: back }));
  const gp: GatePass = {
    id, plant, passNo: docNumber.next(plant, 'GPR', new Date(createdAt)), type: 'RETURNABLE', status: s.status, items, purpose: s.purpose,
    expectedReturn: addDays(ctx.today, s.backInDays), refType: 'RETURNABLE', createdAt,
  };
  if (s.vehicle) gp.vehicleNo = s.vehicle;
  if (s.status !== 'PENDING_APPROVAL') gp.approvedBy = 'PH';
  if (s.outDaysAgo !== undefined && s.status !== 'APPROVED' && s.status !== 'PENDING_APPROVAL') gp.outAt = istAt(addDays(ctx.today, -s.outDaysAgo), 10, 40).toISOString();
  db.gatePasses[id] = gp;
  db.kv[`gate.party:${id}`] = s.party;
  const log = items.flatMap((it, index) => (it.returnedQty > 0 ? [{
    at: istAt(addDays(ctx.today, Math.min(-1, s.backInDays)), 16, 5).toISOString(), by: 'GS' as RoleCode, index, desc: it.desc, qty: it.returnedQty,
  }] : []));
  if (log.length) db.kv[`gate.returns:${id}`] = log;
  return gp;
}

const PLX_RT: RtSeed[] = [
  { party: 'Shree Engineering Works, Rudrapur', items: [['Die 600mm', 1, 'D-17', 0], ['Die adaptor plate', 1, 'D-17A', 0]], purpose: 'Re-machining of worn die lips', outDaysAgo: 12, backInDays: -3, vehicle: 'UK06CA2219', status: 'OUT' },
  { party: 'Kumaon Rubber Rollers, Haldwani', items: [['Nip roller', 2, 'R-04', 1]], purpose: 'Rubber re-coating', outDaysAgo: 6, backInDays: 4, vehicle: 'UK04TA7781', status: 'PARTLY_RETURNED' },
  { party: 'Doon Motor Rewinding, Dehradun', items: [['Gearbox, Wash Line 2', 1, 'GB-02', 1]], purpose: 'Bearing replacement', outDaysAgo: 20, backInDays: -9, vehicle: 'UK07CB1180', status: 'CLOSED' },
  { party: 'Precision Calibration Lab, Rudrapur', items: [['Weighbridge load cell', 1, 'LC-3', 0]], purpose: 'Calibration and certificate', outDaysAgo: 2, backInDays: 5, status: 'OUT' },
];

const PLM_RT: RtSeed[] = [
  { party: 'Roto Cylinders, Kashipur', items: [['Printing cylinder', 4, 'PC-11..14', 0]], purpose: 'Re-engraving for new artwork', outDaysAgo: 8, backInDays: -1, vehicle: 'UK18CA4402', status: 'OUT' },
  { party: 'Sharp Edge Tools, Haldwani', items: [['Cutter blade set', 1, 'CB-2', 1]], purpose: 'Re-sharpening', outDaysAgo: 15, backInDays: -6, status: 'CLOSED' },
];

export function buildPlxReturnables(db: DbDraft, ctx: SeedContext): void {
  for (const s of PLX_RT) addReturnable(db, ctx, 'PLX', s);
}

export function buildPlmReturnables(db: DbDraft, ctx: SeedContext): void {
  for (const s of PLM_RT) addReturnable(db, ctx, 'PLM', s);
}

/** Demo-only: a returnable in the PH inbox, one approved and waiting at the gate, and recent outward history. */
export function buildGateDemo(db: DbDraft, ctx: SeedContext): void {
  const pending = addReturnable(db, ctx, 'PLX', {
    party: 'Shree Engineering Works, Rudrapur', items: [['Screen changer filter pack', 6, 'SC-1', 0], ['Breaker plate', 1, 'BP-1', 0]],
    purpose: 'Burn-off cleaning of filter packs', backInDays: 3, status: 'PENDING_APPROVAL',
  });
  const ap: ApprovalItem = {
    id: newId('ap'), plant: 'PLX', type: 'GATE_PASS', title: `Returnable ${pending.passNo} · Shree Engineering Works`, refType: 'GATE_PASS', refId: pending.id,
    refNo: pending.passNo, raisedBy: 'SK', raisedAt: pending.createdAt, keyValue: '7 items · back in 3 days', keyValueKind: 'TEXT', status: 'PENDING',
    payload: { kind: 'RETURNABLE', partyName: 'Shree Engineering Works, Rudrapur' },
  };
  db.approvals[ap.id] = ap;
  pending.approvalId = ap.id;
  addReturnable(db, ctx, 'PLX', {
    party: 'Kumaon Rubber Rollers, Haldwani', items: [['Pinch roller', 1, 'R-09', 0]], purpose: 'Rubber re-coating', outDaysAgo: 0, backInDays: 6, vehicle: 'UK04TA7781', status: 'APPROVED',
  });

  const customers = Object.values(db.parties).filter((p) => p.plant === 'PLX' && p.kind === 'CUSTOMER').slice(0, 3);
  const trucks = ['UK06CB3341', 'UP25T1234', 'HR55K7712'];
  customers.forEach((c, i) => {
    const day = addDays(ctx.today, -(i + 1));
    const inAt = istAt(day, 9 + i, 15).toISOString();
    const id = newId('gp');
    db.gatePasses[id] = {
      id, plant: 'PLX', passNo: docNumber.next('PLX', 'GPO', new Date(inAt)), type: 'OUTWARD', status: 'CLOSED', vehicleNo: trucks[i], driverName: ['Suresh Pal', 'Rakesh Negi', 'Imran Ali'][i],
      partyId: c.id, materialType: ['RPSF Solid Black', 'RPSF Hollow', 'rPET chips'][i], approxQty: [9000, 7500, 12000][i], ewayBillNo: `3512${String(45678901 + i * 7919)}`,
      sealNo: `SL-${4400 + i * 13}`, inAt, outAt: istAt(day, 12 + i, 40).toISOString(), createdAt: inAt,
    };
  });
}
