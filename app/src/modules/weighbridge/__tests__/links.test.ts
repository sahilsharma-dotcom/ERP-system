import { api } from '@/api';
import { getDb, transact } from '@/store/db';
import { asRole, loadFixture } from '@/test/helpers';
import { dealersOnly, toAtGate, toTare, toUnloaded } from '@/modules/procurement/__tests__/flow';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';

describe('MP-12 Weigh slip links: the Scrap receipt creates its slip', () => {
  beforeEach(() => dealersOnly());

  it('TC-MP12-01 gross weighing creates an Open slip linked to the receipt and its gate pass, numbered with the receipt WS no', async () => {
    const id = await toAtGate();
    const r = await api.procurement.recordGross(id, 18450);
    const slip = await api.weighbridge.slipFor('SCRAP_RECEIPT', id);
    expect(slip).toMatchObject({
      slipNo: r.weighSlipNo, vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', partyId: 'D-01', firstWeight: 18450, status: 'OPEN',
      gatePassId: r.gatePassId, doc: { type: 'SCRAP_RECEIPT', id }, origin: 'SCRAP_RECEIPT', docNo: r.receiptNo,
    });
    expect(slip!.slipNo).toBe('PLX/WS/26-27/0001');
    expect(getDb().counters['doc:PLX/WBS/26-27']).toBeUndefined();
    expect((await api.weighbridge.register()).map((s) => s.id)).toEqual([slip!.id]);
  });

  it('TC-MP12-02 tare weighing completes the slip with the same gross, tare and net as the receipt', async () => {
    const id = await toTare({ gross: 18450, tare: 6200 });
    const r = (await api.procurement.receipt(id)).receipt;
    const slip = await api.weighbridge.slipFor('SCRAP_RECEIPT', id);
    expect(slip).toMatchObject({ status: 'COMPLETE', gross: r.gross, tare: r.tare, net: r.net, grossAt: r.grossAt, tareAt: r.tareAt });
    expect(slip).toMatchObject({ gross: 18450, tare: 6200, net: 12250 });
  });

  it("TC-MP12-03 the register cannot capture the second weight or change the links of a receipt's slip", async () => {
    const id = await toUnloaded();
    const slip = (await api.weighbridge.slipFor('SCRAP_RECEIPT', id))!;
    await expect(api.weighbridge.recordSecond(slip.id, 6200)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    await expect(api.weighbridge.link(slip.id, { doc: null })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect((await api.weighbridge.slip(slip.id)).status).toBe('OPEN');
  });

  it('TC-MP12-04 a receipt weighed before this change (no slip) gets a complete slip at tare', async () => {
    const id = await toAtGate();
    await api.procurement.recordGross(id, 18450);
    transact((db) => { db.weighSlips = {}; });
    await api.procurement.markUnloaded(id);
    await api.procurement.recordTare(id, 6200);
    const slip = await api.weighbridge.slipFor('SCRAP_RECEIPT', id);
    expect(slip).toMatchObject({ slipNo: 'PLX/WS/26-27/0001', status: 'COMPLETE', gross: 18450, tare: 6200, net: 12250 });
  });

  it('TC-MP12-05 a slip cannot be linked by hand to a receipt that has not been weighed', async () => {
    const id = await toAtGate({ vehicle: 'UK06AB9999' });
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB9999', purpose: 'SCRAP_INWARD', firstWeight: 18000 });
    await expect(api.weighbridge.link(s.id, { doc: { type: 'SCRAP_RECEIPT', id } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP12-06 a failure in the weighing rolls back the slip too', async () => {
    const id = await toAtGate();
    await expect(api.procurement.recordGross(id, 500)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await api.weighbridge.slipFor('SCRAP_RECEIPT', id)).toBeNull();
  });
});

describe('MP-12 Weigh slip links: Dispatch, GRN, Scrap sale', () => {
  beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

  async function dispatchAndSlip() {
    const so = await confirmedSO(4000);
    const d = await dispatchFifo(so.id, 4000);
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
    return { d, s };
  }

  it('TC-MP12-10 a slip is linked to a Dispatch; the slip takes its gate pass and party, and the Dispatch finds its slip', async () => {
    const { d, s } = await dispatchAndSlip();
    const linked = await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
    expect(linked).toMatchObject({ doc: { type: 'DISPATCH', id: d.id }, gatePassId: d.gatePassId, partyId: d.customerId, docNo: d.dnNo, docLabel: 'Dispatch' });
    expect(linked.gatePassNo).toBe(getDb().gatePasses[d.gatePassId].passNo);
    expect(linked.docPath).toBe(`/sales/dispatches/${d.id}`);
    expect((await api.weighbridge.slipFor('DISPATCH', d.id))?.id).toBe(s.id);
    expect((await api.weighbridge.register())[0]).toMatchObject({ docNo: d.dnNo });
  });

  it('TC-MP12-11 one slip per document: a second slip cannot take the same Dispatch', async () => {
    const { d, s } = await dispatchAndSlip();
    await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
    const other = await api.weighbridge.start({ vehicleNo: 'UK07CD5678', purpose: 'SALES_DISPATCH', firstWeight: 7000 });
    await expect(api.weighbridge.link(other.id, { doc: { type: 'DISPATCH', id: d.id } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP12-12 a link can be cleared, and a gate pass linked on its own', async () => {
    const { d, s } = await dispatchAndSlip();
    await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
    const cleared = await api.weighbridge.link(s.id, { doc: null, gatePassId: null });
    expect(cleared.doc).toBeUndefined();
    expect(cleared.gatePassId).toBeUndefined();
    expect(await api.weighbridge.slipFor('DISPATCH', d.id)).toBeNull();
    const gp = await api.weighbridge.link(s.id, { gatePassId: d.gatePassId });
    expect(gp).toMatchObject({ gatePassId: d.gatePassId });
    expect(gp.doc).toBeUndefined();
  });

  it('TC-MP12-13 unknown documents and gate passes are refused', async () => {
    const { s } = await dispatchAndSlip();
    await expect(api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: 'nope' } })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(api.weighbridge.link(s.id, { gatePassId: 'nope' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('TC-MP12-14 the gate cannot link slips; Sales/Dispatch can', async () => {
    const { d, s } = await dispatchAndSlip();
    asRole('GS');
    await expect(api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    asRole('SD');
    await expect(api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } })).resolves.toMatchObject({ docNo: d.dnNo });
  });

  it('TC-MP12-15 a slip is linked to a Scrap sale, shown by its invoice no', async () => {
    asRole('PH');
    const buyerId = (await api.sales.scrapBuyers())[0].id;
    const { sale } = await api.sales.createScrapSale({ buyerId, lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg: 1100, rate: 18 }], vehicleNo: 'UK06AB4321' });
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB4321', purpose: 'SCRAP_SALE', firstWeight: 6000 });
    const linked = await api.weighbridge.link(s.id, { doc: { type: 'SCRAP_SALE', id: sale.id } });
    expect(linked).toMatchObject({ docNo: getDb().invoices[sale.invoiceId].invoiceNo, gatePassId: sale.gatePassId, docLabel: 'Scrap sale' });
  });

  it('TC-MP12-16 link targets list unlinked documents and the gate passes; unlinked slips list slips with no document', async () => {
    const { d, s } = await dispatchAndSlip();
    const t = await api.weighbridge.linkTargets();
    expect(t.documents.find((x) => x.type === 'DISPATCH' && x.id === d.id)).toMatchObject({ no: d.dnNo, vehicleNo: 'UK06AB1234' });
    expect(t.gatePasses.map((g) => g.id)).toContain(d.gatePassId);
    expect((await api.weighbridge.unlinkedSlips()).map((x) => x.id)).toEqual([s.id]);
    await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
    expect((await api.weighbridge.linkTargets()).documents.find((x) => x.id === d.id)).toBeUndefined();
    expect((await api.weighbridge.linkTargets(s.id)).documents.find((x) => x.id === d.id)).toBeDefined();
    expect(await api.weighbridge.unlinkedSlips()).toEqual([]);
  });
});

describe('MP-12 Weigh slip links: GRN', () => {
  it('TC-MP12-17 a slip is linked to a GRN, shown by its GRN no', async () => {
    dealersOnly();
    const { toApproved } = await import('@/modules/procurement/__tests__/flow');
    const p = await toApproved({ vehicle: 'UK06AB1234' });
    const r = (await api.procurement.receipt(p.id)).receipt;
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK08EF1111', purpose: 'RM_INWARD', firstWeight: 15000 });
    const linked = await api.weighbridge.link(s.id, { doc: { type: 'GRN', id: r.grnId! } });
    expect(linked).toMatchObject({ docNo: getDb().grns[r.grnId!].grnNo, docLabel: 'GRN', docPath: `/procurement/grn/${r.grnId}` });
  });
});
