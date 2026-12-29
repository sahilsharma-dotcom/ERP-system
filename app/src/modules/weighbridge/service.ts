/**
 * Weighbridge register (Maharishi parity, ticket 11). Owns `db.weighSlips`: every truck weighed at the plant,
 * whatever it was for. Synchronous; `api.ts` wraps each function in `apiCall`. Writes run inside `transact`.
 * Emits `weighSlip.started` and `weighSlip.completed` ({ slipId }) for later rules (auto-link, unusual tare).
 */
import { rolePerson } from '@/app/roles';
import { InvalidTransitionError, NotFoundError, ValidationError } from '@/lib/errors';
import { emit } from '@/lib/events';
import { docNumber } from '@/lib/docNumber';
import { istDate, nowIso, today } from '@/lib/time';
import { isValidVehicleNo, normaliseVehicleNo } from '@/lib/validators';
import { getDb, newId, transact, type Db, type DbDraft } from '@/store/db';
import { activePlant, currentRole, requireRole } from '@/store/session';
import type { RoleCode } from '@/types';
import { grossTare, PURPOSES, purposeLabel, validateFee, validateWeight } from './logic';
import type { WeighPurpose, WeighSlip, WeighSlipStatus } from './types';

/**
 * Document type for register slips: PLX/WBS/26-27/0001, per plant and FY.
 * (`WS` stays with the scrap receipt's own gross weighing until ticket 12/13 merge the two.)
 */
export const WEIGH_SLIP_DOC = 'WBS';
/** Who may capture weights. The register is visible to the same roles. */
export const WEIGH_ROLES: RoleCode[] = ['WB', 'PH'];
const FEE_PURPOSE: WeighPurpose = 'OTHER';
const PURPOSE_SET = new Set<WeighPurpose>(PURPOSES.map((p) => p.value));

const slipsOf = (db: Db = getDb()): WeighSlip[] => Object.values(db.weighSlips ?? {}).filter((s) => s.plant === activePlant());

function slipDraft(db: DbDraft, id: string): WeighSlip {
  const s = db.weighSlips?.[id];
  if (!s || s.plant !== activePlant()) throw new NotFoundError(`Weigh slip ${id} not found`);
  return s as WeighSlip;
}

function partyLabel(s: WeighSlip, db: Db = getDb()): string | undefined {
  const p = s.partyId ? db.parties[s.partyId] : undefined;
  if (p) return p.town ? `${p.name}, ${p.town}` : p.name;
  return s.partyName;
}

function checkFee(purpose: WeighPurpose, fee: number | undefined): number | undefined {
  if (fee === undefined) return undefined;
  if (purpose !== FEE_PURPOSE) throw new ValidationError('A fee applies only to an Empty/Other weighment', { field: 'fee' });
  return validateFee(fee);
}

export interface StartInput {
  vehicleNo: string;
  purpose: WeighPurpose;
  /** kg, 1,000–60,000. */
  firstWeight: number;
  /** Master party (dealer / supplier / customer) of the active plant. */
  partyId?: string;
  /** Free-text party for a third-party weighing. Ignored when `partyId` is given. */
  partyName?: string;
  /** ₹, Empty/Other only. */
  fee?: number;
  remarks?: string;
}

/** Start a weighment: capture the first weight. The slip is Open until the second weight. */
export function start(input: StartInput): WeighSlip {
  requireRole(...WEIGH_ROLES);
  const vehicleNo = normaliseVehicleNo(input.vehicleNo ?? '');
  if (!isValidVehicleNo(vehicleNo)) throw new ValidationError('Enter a valid vehicle number, e.g. UK06AB1234', { field: 'vehicleNo' });
  if (!PURPOSE_SET.has(input.purpose)) throw new ValidationError('Choose a purpose', { field: 'purpose' });
  const firstWeight = validateWeight(input.firstWeight, 'First weight');
  const fee = checkFee(input.purpose, input.fee);
  return transact((db) => {
    const plant = activePlant();
    if (input.partyId && db.parties[input.partyId]?.plant !== plant) throw new NotFoundError(`Party ${input.partyId} not found`);
    const open = slipsOf(db).find((s) => s.vehicleNo === vehicleNo && s.status === 'OPEN');
    if (open) throw new ValidationError(`${vehicleNo} already has an open weigh slip ${open.slipNo}`, { field: 'vehicleNo', slipId: open.id });
    const at = nowIso();
    const slip: WeighSlip = {
      id: newId('ws'), plant, slipNo: docNumber.next(plant, WEIGH_SLIP_DOC, new Date(at)), vehicleNo, purpose: input.purpose,
      firstWeight, firstAt: at, firstBy: currentRole(), status: 'OPEN', date: istDate(at),
    };
    if (input.partyId) slip.partyId = input.partyId;
    else if (input.partyName?.trim()) slip.partyName = input.partyName.trim();
    if (fee !== undefined) slip.fee = fee;
    if (input.remarks?.trim()) slip.remarks = input.remarks.trim();
    db.weighSlips ??= {};
    db.weighSlips[slip.id] = slip;
    emit('weighSlip.started', { slipId: slip.id });
    return slip;
  });
}

/** Capture the second weight; gross = the higher reading, tare = the lower. */
export function recordSecond(id: string, kg: number): WeighSlip {
  requireRole(...WEIGH_ROLES);
  const second = validateWeight(kg, 'Second weight');
  return transact((db) => {
    const s = slipDraft(db, id);
    if (s.status !== 'OPEN') throw new InvalidTransitionError(`Weigh slip ${s.slipNo} already has both weights`);
    const at = nowIso();
    const { gross, tare, net, grossFirst } = grossTare(s.firstWeight, second);
    Object.assign(s, {
      secondWeight: second, secondAt: at, secondBy: currentRole(), gross, tare, net,
      grossAt: grossFirst ? s.firstAt : at, tareAt: grossFirst ? at : s.firstAt, status: 'COMPLETE',
    } satisfies Partial<WeighSlip>);
    emit('weighSlip.completed', { slipId: s.id });
    return s;
  });
}

/** Set (or clear with `undefined`) the fee on an Empty/Other slip. */
export function setFee(id: string, fee: number | undefined): WeighSlip {
  requireRole(...WEIGH_ROLES);
  return transact((db) => {
    const s = slipDraft(db, id);
    const v = checkFee(s.purpose, fee);
    if (v === undefined) delete s.fee;
    else s.fee = v;
    return s;
  });
}

export interface SlipView extends WeighSlip {
  purposeLabel: string;
  /** Master party "Name, Town", else the free-text party. */
  partyName?: string;
  /** The person who captured the last weight. */
  operatorName: string;
}

const view = (s: WeighSlip, db: Db = getDb()): SlipView => ({
  ...s, purposeLabel: purposeLabel(s.purpose), partyName: partyLabel(s, db), operatorName: rolePerson(s.secondBy ?? s.firstBy),
});

export interface RegisterFilter {
  /** IST date, default today. Open slips from earlier days are carried into today's view. */
  date?: string;
  /** Default 'ALL'. */
  status?: WeighSlipStatus | 'ALL';
  purpose?: WeighPurpose;
  /** Matches slip no, vehicle no or party. */
  q?: string;
}

/** The day's weigh slips at the active plant, newest first. */
export function register(f: RegisterFilter = {}): SlipView[] {
  const db = getDb();
  const date = f.date ?? today();
  const carry = date === today();
  const q = f.q?.replace(/\s+/g, '').toUpperCase();
  return slipsOf(db)
    .filter((s) => s.date === date || (carry && s.status === 'OPEN' && s.date < date))
    .filter((s) => !f.status || f.status === 'ALL' || s.status === f.status)
    .filter((s) => !f.purpose || s.purpose === f.purpose)
    .map((s) => view(s, db))
    .filter((s) => !q || `${s.slipNo}${s.vehicleNo}${s.partyName ?? ''}`.replace(/\s+/g, '').toUpperCase().includes(q))
    .sort((a, b) => b.firstAt.localeCompare(a.firstAt) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

export function slip(id: string): SlipView {
  const db = getDb();
  const s = db.weighSlips?.[id];
  if (!s || s.plant !== activePlant()) throw new NotFoundError(`Weigh slip ${id} not found`);
  return view(s, db);
}

/** Every open slip at the plant (any day), oldest first. For "missing second weight" tasks and badges. */
export function openSlips(): SlipView[] {
  const db = getDb();
  return slipsOf(db).filter((s) => s.status === 'OPEN').sort((a, b) => a.firstAt.localeCompare(b.firstAt)).map((s) => view(s, db));
}
