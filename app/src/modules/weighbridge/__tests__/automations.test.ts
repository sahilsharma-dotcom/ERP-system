import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { addPass } from '@/modules/gate/__tests__/builders';

const VEH = 'UK06AB1234';

async function startSlip(vehicleNo = VEH, firstWeight = 18000) {
  asRole('WB');
  return api.weighbridge.start({ vehicleNo, purpose: 'RM_INWARD', firstWeight });
}

/** A complete visit: loaded in at `gross`, empty out at `tare`. */
async function visit(tare: number, vehicleNo = VEH) {
  const s = await startSlip(vehicleNo, 18000);
  return api.weighbridge.recordSecond(s.id, tare);
}

async function logOf(ruleId: string) {
  asRole('PH');
  return api.automations.log({ ruleId });
}

describe('MP-20 Weigh slip auto-link to the open Gate pass', () => {
  it('TC-MP20-01 a new slip links itself to the one open gate pass of the same vehicle, and the link is logged', async () => {
    const gp = addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: VEH });
    const s = await startSlip();
    const view = await api.weighbridge.slip(s.id);
    expect(view.gatePassId).toBe(gp.id);
    expect(view.gatePassNo).toBe(gp.passNo);
    const log = await logOf('weighSlip.autoLink');
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: 'DONE', subjectId: s.id, subjectNo: s.slipNo });
    expect(log[0].message).toContain(gp.passNo);
  });

  it('TC-MP20-02 number plates are compared ignoring spaces and case', async () => {
    const gp = addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'uk 06 ab 1234' });
    const s = await startSlip('UK06 AB1234');
    expect((await api.weighbridge.slip(s.id)).gatePassId).toBe(gp.id);
  });

  it('TC-MP20-03 two open gate passes for the vehicle: nothing is linked, the operator picks one', async () => {
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: VEH });
    addPass({ type: 'OUTWARD', status: 'APPROVED', vehicleNo: VEH });
    const s = await startSlip();
    expect((await api.weighbridge.slip(s.id)).gatePassId).toBeUndefined();
    expect(await logOf('weighSlip.autoLink')).toHaveLength(0);
  });

  it('TC-MP20-04 closed passes, other vehicles and passes already on another slip do not count', async () => {
    addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: VEH });
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK06AB9999' });
    const s = await startSlip();
    expect((await api.weighbridge.slip(s.id)).gatePassId).toBeUndefined();

    const gp = addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK07CD5555' });
    const first = await startSlip('UK07CD5555');
    expect((await api.weighbridge.slip(first.id)).gatePassId).toBe(gp.id);
    await api.weighbridge.recordSecond(first.id, 6000);
    const again = await startSlip('UK07CD5555');
    expect((await api.weighbridge.slip(again.id)).gatePassId).toBeUndefined();
  });

  it('TC-MP20-05 switched off, the auto-link does nothing', async () => {
    asRole('PH');
    await api.automations.updateRule('weighSlip.autoLink', { enabled: false });
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: VEH });
    const s = await startSlip();
    expect((await api.weighbridge.slip(s.id)).gatePassId).toBeUndefined();
    expect(await logOf('weighSlip.autoLink')).toHaveLength(0);
  });
});

describe('MP-20 Unusual tare alert', () => {
  it('TC-MP20-10 a tare more than 2% off the average of past visits is flagged on the slip, in the bell and in the log', async () => {
    await visit(6000);
    await visit(6050);
    await visit(5950);
    const s = await visit(6200); // avg 6,000: +3.33%
    expect((await api.weighbridge.slip(s.id)).tareAlert).toEqual({ avgTare: 6000, diffPct: 3.33, visits: 3, limitPct: 2 });

    const alerts = await api.automations.alerts(); // as WB
    expect(alerts.unread).toBe(1);
    expect(alerts.items[0]).toMatchObject({ subjectId: s.id, notify: 'WB' });
    const log = await logOf('weighSlip.unusualTare');
    expect(log).toHaveLength(1);
    expect(log[0].message).toContain('3.3% above the average 6,000 kg over 3 past visits');
  });

  it('TC-MP20-11 within the limit, or a lighter tare within it, raises nothing', async () => {
    await visit(6000);
    await visit(6050);
    await visit(5950);
    const s = await visit(5900); // -1.67%
    expect((await api.weighbridge.slip(s.id)).tareAlert).toBeUndefined();
    expect(await logOf('weighSlip.unusualTare')).toHaveLength(0);
  });

  it('TC-MP20-12 needs at least 3 past visits', async () => {
    await visit(6000);
    await visit(6000);
    const s = await visit(7000);
    expect((await api.weighbridge.slip(s.id)).tareAlert).toBeUndefined();
  });

  it('TC-MP20-13 the threshold is a plant setting; a lower tare is flagged too', async () => {
    asRole('PH');
    await api.automations.updateRule('weighSlip.unusualTare', { settings: { pct: 1 } });
    await visit(6000);
    await visit(6050);
    await visit(5950);
    const s = await visit(5900);
    expect((await api.weighbridge.slip(s.id)).tareAlert).toMatchObject({ diffPct: -1.67, limitPct: 1 });
    expect((await logOf('weighSlip.unusualTare'))[0].message).toContain('below');
  });

  it('TC-MP20-14 other vehicles are not past visits; plates match ignoring spaces and case', async () => {
    await visit(6000, 'UK06 ab1234');
    await visit(6000, 'UK07CD5555');
    await visit(6000, 'uk06ab 1234');
    await visit(6000, 'UK07CD5555');
    const s = await visit(7000);
    expect((await api.weighbridge.slip(s.id)).tareAlert).toBeUndefined();
    await visit(6000);
    const t = await visit(7000); // past: 6000, 6000, 7000, 6000 → avg 6,250
    expect((await api.weighbridge.slip(t.id)).tareAlert).toMatchObject({ avgTare: 6250, visits: 4 });
  });

  it('TC-MP20-15 switched off, no alert', async () => {
    asRole('PH');
    await api.automations.updateRule('weighSlip.unusualTare', { enabled: false });
    await visit(6000);
    await visit(6000);
    await visit(6000);
    const s = await visit(7000);
    expect((await api.weighbridge.slip(s.id)).tareAlert).toBeUndefined();
    expect(await logOf('weighSlip.unusualTare')).toHaveLength(0);
  });
});
