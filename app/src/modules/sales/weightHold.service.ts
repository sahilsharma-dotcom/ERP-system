/**
 * Ticket 14: weight hold on a Dispatch's outward Gate pass (spec stories 59, 70–71).
 * When the linked weigh slip's net differs from the invoiced weight by more than the plant tolerance, a WEIGHT_HOLD
 * approval is raised on the Gate pass. "Is it on hold?" is asked of the approvals interface (no copied status field);
 * both mark-OUT paths read `weightHoldCheck`: dispatch.service.ts directly, gate/service.ts through its exit-check registry.
 * Approve = release with a reason. Reject = send back for reloading: the slip is unlinked and the truck waits for a new weighing.
 */
import { NotFoundError, ValidationError } from '@/lib/errors';
import { getDb } from '@/store/db';
import { createApproval } from '@/modules/approvals/service';
import { holdsFor, latestHold, pendingHold, type HoldKind } from '@/modules/approvals/holds';
import type { ApproveContext } from '@/modules/approvals/approval.registry';
import { getSettings } from '@/modules/masters/masters.service';
import { slipOfDoc } from '@/modules/weighbridge/links';
import { link } from '@/modules/weighbridge/service';
import type { WeighSlip } from '@/modules/weighbridge/types';
import type { ApprovalItem, ApprovalStatus, Dispatch } from '@/types';
import { pickedKg } from './fulfil.logic';
import { activePlant } from '@/store/session';
import { DEFAULT_DISPATCH_WEIGHT_TOLERANCE_PCT, weightDifference } from './weightHold.logic';

export const WEIGHT_HOLD = 'WEIGHT_HOLD';
export const WEIGHT_HOLD_REF = 'GATE_PASS';
export const WEIGHT_HOLD_KIND: HoldKind = { type: WEIGHT_HOLD, refType: WEIGHT_HOLD_REF };

/** Snapshot stored on the hold when it is raised. */
export interface WeightHoldPayload {
  dispatchId: string;
  dnNo: string;
  gatePassNo: string;
  vehicleNo: string;
  slipId: string;
  slipNo: string;
  loadedNet: number;
  invoicedKg: number;
  invoiced: boolean;
  diffKg: number;
  diffPct: number;
  tolerancePct: number;
}

/** What the Plant Head types to release a hold (approval `finalValues`). */
export interface WeightHoldRelease {
  releaseReason: string;
}

export const tolerancePct = (): number => getSettings()?.dispatchWeightTolerancePct ?? DEFAULT_DISPATCH_WEIGHT_TOLERANCE_PCT;

/** Invoiced kg: the active Tax invoice's lines, else the dispatched (to be invoiced) picks. */
function invoicedWeight(d: Dispatch): { kg?: number; invoiced: boolean } {
  const db = getDb();
  const inv = d.invoiceId ? db.invoices[d.invoiceId] : undefined;
  if (inv && inv.status !== 'CANCELLED') {
    return { kg: pickedKg(inv.lines.map((l) => ({ qty: l.qty, uom: l.uom, kgPerUnit: db.items[l.itemId]?.kgPerUnit }))), invoiced: true };
  }
  return { kg: pickedKg(d.picks.map((p) => ({ qty: p.qty, uom: db.items[p.itemId]?.uom ?? 'kg', kgPerUnit: db.items[p.itemId]?.kgPerUnit }))), invoiced: false };
}

const completeSlip = (d: Dispatch): WeighSlip | undefined => {
  const s = slipOfDoc(getDb(), { type: 'DISPATCH', id: d.id });
  return s && s.status === 'COMPLETE' && s.net !== undefined ? s : undefined;
};

const payloadOf = (a: ApprovalItem) => a.payload as WeightHoldPayload;
const dispatchOfPass = (gatePassId: string): Dispatch | undefined => {
  const gp = getDb().gatePasses[gatePassId];
  return gp?.refType === 'DISPATCH' && gp.refId ? getDb().dispatches[gp.refId] : undefined;
};

/** The reload decision is still open: the latest hold was "reload" and the Dispatch has not been weighed again since. */
function awaitingReweigh(holds: ApprovalItem[], d: Dispatch | undefined): boolean {
  const last = holds[holds.length - 1];
  if (!last || last.status !== 'REJECTED' || !d) return false;
  const s = completeSlip(d);
  return !s || s.id === payloadOf(last).slipId;
}

/** Raise a weight hold if the Dispatch's complete slip is beyond tolerance. Joins the caller's transaction. */
export function evaluateDispatchWeight(dispatchId: string): ApprovalItem | undefined {
  const db = getDb();
  const d = db.dispatches[dispatchId];
  const gp = d ? db.gatePasses[d.gatePassId] : undefined;
  if (!d || !gp || gp.status !== 'INSIDE') return undefined;
  const slip = completeSlip(d);
  const w = invoicedWeight(d);
  if (!slip || w.kg === undefined) return undefined;
  const holds = holdsFor(WEIGHT_HOLD_KIND, gp.id);
  if (holds.some((h) => h.status === 'PENDING' || payloadOf(h).slipId === slip.id)) return undefined;
  const tol = tolerancePct();
  const diff = weightDifference(slip.net!, w.kg, tol);
  if (diff.withinTolerance) return undefined;
  const payload: WeightHoldPayload = {
    dispatchId: d.id, dnNo: d.dnNo, gatePassNo: gp.passNo, vehicleNo: d.vehicleNo, slipId: slip.id, slipNo: slip.slipNo,
    loadedNet: slip.net!, invoicedKg: w.kg, invoiced: w.invoiced, diffKg: diff.diffKg, diffPct: diff.diffPct, tolerancePct: tol,
  };
  return createApproval({
    type: WEIGHT_HOLD, refType: WEIGHT_HOLD_REF, refId: gp.id, refNo: `${d.dnNo} · ${gp.passNo}`, title: 'Weight hold',
    keyValue: diff.diffKg, keyValueKind: 'KG', payload, originalValues: { releaseReason: '' } satisfies WeightHoldRelease,
  });
}

/** Event hook: a slip was completed or linked. */
export function onSlipChanged(slipId: string): void {
  const s = getDb().weighSlips?.[slipId];
  if (s?.doc?.type === 'DISPATCH') evaluateDispatchWeight(s.doc.id);
}

/** Event hook: a Tax invoice was created (the invoiced weight is now known). */
export function onInvoiceCreated(invoiceId: string): void {
  const d = Object.values(getDb().dispatches).find((x) => x.invoiceId === invoiceId);
  if (d) evaluateDispatchWeight(d.id);
}

/** Exit-check item for a Gate pass, or undefined when no weight hold was ever raised on it. */
export function weightHoldCheck(gatePassId: string): { done: boolean; label: string; missing: string } | undefined {
  const holds = holdsFor(WEIGHT_HOLD_KIND, gatePassId);
  if (!holds.length) return undefined;
  if (pendingHold(WEIGHT_HOLD_KIND, gatePassId)) return { done: false, label: 'Weight hold', missing: 'On weight hold' };
  if (awaitingReweigh(holds, dispatchOfPass(gatePassId))) return { done: false, label: 'Re-weighing after reload', missing: 'Awaiting re-weighing' };
  return { done: true, label: holds[holds.length - 1].status === 'APPROVED' ? 'Weight hold released' : 'Re-weighed after reload', missing: 'On weight hold' };
}

/** Approve = release: a reason is required (kept as the approval's final values). */
export function releaseWeightHold(_item: ApprovalItem, ctx: ApproveContext): void {
  const reason = (ctx.finalValues as Partial<WeightHoldRelease> | undefined)?.releaseReason?.trim();
  if (!reason) throw new ValidationError('Enter a reason to release the weight hold', { field: 'releaseReason' });
}

/** Reject = reload: unlink the held slip so the Dispatch is weighed again. */
export function reloadDispatch(item: ApprovalItem): void {
  const p = payloadOf(item);
  const s = slipOfDoc(getDb(), { type: 'DISPATCH', id: p.dispatchId });
  if (s && s.id === p.slipId) link(s.id, { doc: null });
}

export interface DispatchWeight {
  slipId?: string;
  slipNo?: string;
  /** Net from the linked, complete weigh slip. */
  loadedNet?: number;
  invoicedKg?: number;
  /** false = no active Tax invoice yet; invoicedKg is the dispatched weight. */
  invoiced: boolean;
  diffKg?: number;
  diffPct?: number;
  tolerancePct: number;
  withinTolerance?: boolean;
  /** The latest weight hold on the Gate pass. */
  hold?: { id: string; status: ApprovalStatus; reason?: string; decidedAt?: string };
  awaitingReweigh: boolean;
}

/** Loaded net vs invoiced weight for the Dispatch page. */
export function dispatchWeight(dispatchId: string): DispatchWeight {
  const d = getDb().dispatches[dispatchId];
  if (!d || d.plant !== activePlant()) throw new NotFoundError(`Dispatch ${dispatchId} not found`);
  const slip = completeSlip(d);
  const w = invoicedWeight(d);
  const tol = tolerancePct();
  const holds = holdsFor(WEIGHT_HOLD_KIND, d.gatePassId);
  const last = latestHold(WEIGHT_HOLD_KIND, d.gatePassId);
  const out: DispatchWeight = { invoiced: w.invoiced, invoicedKg: w.kg, tolerancePct: tol, awaitingReweigh: awaitingReweigh(holds, d) };
  if (slip) Object.assign(out, { slipId: slip.id, slipNo: slip.slipNo, loadedNet: slip.net });
  if (slip && w.kg !== undefined) Object.assign(out, weightDifference(slip.net!, w.kg, tol));
  if (last) {
    const reason = last.status === 'APPROVED' ? (last.finalValues as Partial<WeightHoldRelease> | undefined)?.releaseReason : last.reason;
    out.hold = { id: last.id, status: last.status, reason, decidedAt: last.decidedAt };
    if (out.hold.reason === undefined) delete out.hold.reason;
    if (out.hold.decidedAt === undefined) delete out.hold.decidedAt;
  }
  for (const k of Object.keys(out) as (keyof DispatchWeight)[]) if (out[k] === undefined) delete out[k];
  return out;
}
