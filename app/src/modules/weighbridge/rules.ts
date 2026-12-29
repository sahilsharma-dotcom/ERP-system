/**
 * Weighbridge automation rules (Maharishi parity, ticket 20; spec stories 80–81). Event rules registered in
 * register.rules.ts and run by the automations engine inside the weighing transaction; a failure is logged and
 * never blocks the save. Both can be switched off and change their settings on the Automations page.
 */
import { normaliseVehicleNo } from '@/lib/validators';
import { getDb, transact } from '@/store/db';
import { onEvent, type AutomationRule } from '@/modules/automations/rule.registry';
import type { GatePass, GatePassStatus, PlantCode } from '@/types';
import { link } from './service';
import { tareDeviation, TARE_MIN_VISITS } from './logic';
import type { WeighSlip } from './types';

export const AUTO_LINK_RULE = 'weighSlip.autoLink';
export const UNUSUAL_TARE_RULE = 'weighSlip.unusualTare';

/** A gate pass is open while its vehicle is still in the plant. */
const OPEN_PASS: GatePassStatus[] = ['INSIDE', 'PENDING_APPROVAL', 'APPROVED'];

const slipOf = (id: string, plant: PlantCode): WeighSlip | undefined => {
  const s = getDb().weighSlips?.[id];
  return s && s.plant === plant ? s : undefined;
};

/** Open gate passes at the plant for the vehicle (plates compared ignoring spaces and case), not linked to another slip. */
export function openPassesFor(plant: PlantCode, vehicleNo: string, slipId?: string): GatePass[] {
  const db = getDb();
  const veh = normaliseVehicleNo(vehicleNo);
  const taken = new Set(Object.values(db.weighSlips ?? {}).filter((s) => s.id !== slipId && s.gatePassId).map((s) => s.gatePassId));
  return Object.values(db.gatePasses).filter((g) =>
    g.plant === plant && OPEN_PASS.includes(g.status) && !!g.vehicleNo && normaliseVehicleNo(g.vehicleNo) === veh && !taken.has(g.id));
}

export const autoLinkRule: AutomationRule = {
  id: AUTO_LINK_RULE,
  title: 'Weigh slip auto-link',
  description: 'Links a new weigh slip to the open Gate pass of the same vehicle. With no match, or more than one, the operator picks it.',
  trigger: onEvent('weighSlip.started', (ctx, { slipId }) => {
    const s = slipOf(slipId, ctx.plant);
    if (!s || s.gatePassId || s.origin) return;
    const passes = openPassesFor(ctx.plant, s.vehicleNo, s.id);
    if (passes.length !== 1) return;
    const gp = passes[0];
    ctx.fire({
      key: `autolink:${s.id}`,
      message: `Linked weigh slip ${s.slipNo} (${s.vehicleNo}) to gate pass ${gp.passNo}`,
      subjectType: 'WEIGH_SLIP', subjectId: s.id, subjectNo: s.slipNo,
      act: () => void link(s.id, { gatePassId: gp.id }),
    });
  }),
};

export const unusualTareRule: AutomationRule = {
  id: UNUSUAL_TARE_RULE,
  title: 'Unusual tare alert',
  description: `Alerts the weighbridge when a vehicle's tare differs from its average over past visits (at least ${TARE_MIN_VISITS}) by more than the set %.`,
  settings: [{ key: 'pct', label: 'Alert above', unit: '%', default: 2, min: 0 }],
  trigger: onEvent('weighSlip.completed', (ctx, { slipId }) => {
    const s = slipOf(slipId, ctx.plant);
    if (!s || s.tare === undefined) return;
    const veh = normaliseVehicleNo(s.vehicleNo);
    const past = Object.values(getDb().weighSlips ?? {})
      .filter((p) => p.id !== s.id && p.plant === ctx.plant && p.status === 'COMPLETE' && p.tare !== undefined && normaliseVehicleNo(p.vehicleNo) === veh)
      .map((p) => p.tare!);
    const dev = tareDeviation(s.tare, past);
    const limit = ctx.setting('pct');
    if (!dev || Math.abs(dev.diffPct) <= limit) return;
    const text = `Tare ${s.tare.toLocaleString('en-IN')} kg is ${Math.abs(dev.diffPct).toFixed(1)}% ${dev.diffPct > 0 ? 'above' : 'below'} the average ${dev.avgTare.toLocaleString('en-IN')} kg over ${dev.visits} past visits`;
    ctx.fire({
      key: `tare:${s.id}`,
      message: `Unusual tare on ${s.slipNo} (${s.vehicleNo}): ${text}`,
      subjectType: 'WEIGH_SLIP', subjectId: s.id, subjectNo: s.slipNo,
      notify: { to: 'WB', title: `Unusual tare: ${s.vehicleNo}`, body: `${s.slipNo}: ${text}.`, link: `/weighbridge/slips/${s.id}/print` },
      act: () => transact((db) => {
        db.weighSlips[s.id].tareAlert = { ...dev, limitPct: limit };
      }),
    });
  }),
};
