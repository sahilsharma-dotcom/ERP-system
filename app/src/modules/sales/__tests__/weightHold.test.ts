import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from './fulfil.helpers';

/** Dispatch 4,000 kg, invoice it, and weigh the truck: loaded `gross`, empty `tare`, linked to the Dispatch. */
async function weighedDispatch(net: number, opts: { invoice?: boolean } = {}) {
  const so = await confirmedSO(4000);
  const d = await dispatchFifo(so.id, 4000);
  if (opts.invoice !== false) await api.sales.createInvoice(d.id);
  const slipId = await weigh(d.id, net);
  asRole('GS');
  return { d, slipId };
}

async function weigh(dispatchId: string, net: number, tare = 3000) {
  asRole('WB');
  const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: tare + net });
  await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: dispatchId } });
  await api.weighbridge.recordSecond(s.id, tare);
  return s.id;
}

const holdOf = async (gatePassId: string) =>
  (await api.approvals.list({ type: 'WEIGHT_HOLD' })).filter((a) => a.refId === gatePassId);

describe('MP-14 Weight hold on Dispatch', () => {
  beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

  it('TC-MP14-01 a slip net beyond tolerance puts the Gate pass on weight hold, and both mark-OUT paths refuse it', async () => {
    const { d } = await weighedDispatch(4100); // +2.5% against 0.5%
    asRole('PH');
    const holds = await holdOf(d.gatePassId);
    expect(holds).toHaveLength(1);
    expect(holds[0]).toMatchObject({ status: 'PENDING', refType: 'GATE_PASS', title: 'Weight hold' });
    asRole('GS');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL-1' })).rejects.toMatchObject({ code: 'EXIT_BLOCKED' });
    await expect(api.sales.markGatePassOut(d.gatePassId, { sealNo: 'SL-1' })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect((await api.sales.gatePassOutCheck(d.gatePassId, 'SL-1')).reason).toBe('On weight hold');
    expect((await api.gate.pass(d.gatePassId, { sealNo: 'SL-1' })).checklist.reason).toBe('On weight hold');
  });

  it('TC-MP14-02 within tolerance no hold is raised and the truck can go out', async () => {
    const { d } = await weighedDispatch(4010); // +0.25%
    asRole('PH');
    expect(await holdOf(d.gatePassId)).toHaveLength(0);
    asRole('GS');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL-1' })).resolves.toMatchObject({ status: 'CLOSED' });
  });

  it('TC-MP14-03 the tolerance is a plant setting (default 0.5%)', async () => {
    expect((await api.masters.settings()).dispatchWeightTolerancePct).toBe(0.5);
    asRole('PH');
    await api.masters.updateSettings({ dispatchWeightTolerancePct: 3 });
    const { d } = await weighedDispatch(4100);
    asRole('PH');
    expect(await holdOf(d.gatePassId)).toHaveLength(0);
  });

  it('TC-MP14-04 releasing with a reason lets the Gate pass go OUT; a reason is required', async () => {
    const { d } = await weighedDispatch(3900);
    asRole('PH');
    const [hold] = await holdOf(d.gatePassId);
    await expect(api.approvals.approve(hold.id)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await holdOf(d.gatePassId))[0].status).toBe('PENDING');
    await api.approvals.approve(hold.id, { finalValues: { releaseReason: 'Customer accepts the short load' } });
    asRole('GS');
    await expect(api.sales.markGatePassOut(d.gatePassId, { sealNo: 'SL-1' })).resolves.toMatchObject({ status: 'CLOSED' });
    asRole('SD');
    expect((await api.sales.dispatchWeight(d.id)).hold).toMatchObject({ status: 'APPROVED', reason: 'Customer accepts the short load' });
  });

  it('TC-MP14-05 "reload" returns the Dispatch for a new weighing; the truck stays in until the new weighing is within tolerance', async () => {
    const { d, slipId } = await weighedDispatch(3900);
    asRole('PH');
    const [hold] = await holdOf(d.gatePassId);
    await api.approvals.reject(hold.id, 'Reload 100 kg short');
    expect(await api.weighbridge.slipFor('DISPATCH', d.id)).toBeNull();
    expect((await api.weighbridge.slip(slipId)).doc).toBeUndefined();
    asRole('GS');
    expect((await api.sales.gatePassOutCheck(d.gatePassId, 'SL-1')).reason).toBe('Awaiting re-weighing');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL-1' })).rejects.toMatchObject({ code: 'EXIT_BLOCKED' });
    await weigh(d.id, 4005);
    asRole('GS');
    await expect(api.gate.markOut(d.gatePassId, { sealNo: 'SL-1' })).resolves.toMatchObject({ status: 'CLOSED' });
  });

  it('TC-MP14-06 a re-weighing still beyond tolerance raises a new hold', async () => {
    const { d } = await weighedDispatch(3900);
    asRole('PH');
    await api.approvals.reject((await holdOf(d.gatePassId))[0].id, 'Reload');
    await weigh(d.id, 3950);
    asRole('PH');
    expect((await holdOf(d.gatePassId)).map((h) => h.status)).toEqual(['REJECTED', 'PENDING']);
  });

  it('TC-MP14-07 the weight view gives loaded net vs invoiced weight and the difference', async () => {
    const { d } = await weighedDispatch(4100);
    asRole('SD');
    expect(await api.sales.dispatchWeight(d.id)).toMatchObject({
      loadedNet: 4100, invoicedKg: 4000, invoiced: true, diffKg: 100, diffPct: 2.5, tolerancePct: 0.5, withinTolerance: false, hold: { status: 'PENDING' },
    });
  });

  it('TC-MP14-08 before invoicing, the dispatched weight is what is compared', async () => {
    const { d } = await weighedDispatch(3900, { invoice: false });
    asRole('SD');
    expect(await api.sales.dispatchWeight(d.id)).toMatchObject({ loadedNet: 3900, invoicedKg: 4000, invoiced: false, diffKg: -100, withinTolerance: false });
    asRole('PH');
    expect(await holdOf(d.gatePassId)).toHaveLength(1);
  });

  it('TC-MP14-09 a dispatch with no weigh slip has no hold and no loaded net', async () => {
    const so = await confirmedSO(4000);
    const d = await dispatchFifo(so.id, 4000);
    expect(await api.sales.dispatchWeight(d.id)).toMatchObject({ invoicedKg: 4000 });
    expect((await api.sales.dispatchWeight(d.id)).loadedNet).toBeUndefined();
    expect((await api.sales.gatePassOutCheck(d.gatePassId)).items.map((i) => i.key)).toEqual(['invoice', 'eway', 'seal']);
  });
});
