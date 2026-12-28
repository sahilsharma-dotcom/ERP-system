import { getDb, transact } from '@/store/db';
import { asRole } from '@/test/helpers';
import { getStock } from '@/lib/stock';
import { createParty } from '@/modules/masters/parties.service';
import type { PurchaseOrder } from '@/types';
import {
  convertPRtoPO, createGrn, createPR, getPurchaseOrderView, listOpenPosForGate, listPurchaseOrders, poTotals, truckInAgainstPo,
} from '../purchasing.service';
import { AlreadyConvertedError, OverReceiptError, PoClosedError } from '../errors';

function supplier() {
  return createParty({ type: 'supplier', kind: 'RM_SUPPLIER', name: 'Kumaon Polymers', town: 'Rudrapur', gstRegistered: false });
}

/** PR → PO for `qty` kg PPRF02LA at ₹98.50 + 18%. */
function makePo(qty = 20000) {
  asRole('PO', 'PLM');
  const s = supplier();
  const pr = createPR({ itemId: 'PP_RAFFIA', qty, requiredBy: '2026-12-30' });
  const po = convertPRtoPO(pr.id, { supplierId: s.id, rate: 98.5, gstRate: 18, deliveryDate: '2026-12-29', terms: 'Delivery at Kashipur works' });
  return { s, pr, po };
}

describe('S-61 purchase request → PO', () => {
  it('TC-S61-01 createPR → PLM/PR/26-27/0001, OPEN', () => {
    asRole('PO', 'PLM');
    const pr = createPR({ itemId: 'PP_RAFFIA', qty: 20000, requiredBy: '2026-12-30' });
    expect(pr.prNo).toBe('PLM/PR/26-27/0001');
    expect(pr.status).toBe('OPEN');
    expect(pr.requestedBy).toBeTruthy();
  });

  it('TC-S61-02 qty ≤ 0 or required-by in the past is a validation error', () => {
    asRole('PO', 'PLM');
    expect(() => createPR({ itemId: 'PP_RAFFIA', qty: 0, requiredBy: '2026-12-30' })).toThrow(/qty/i);
    expect(() => createPR({ itemId: 'PP_RAFFIA', qty: -5, requiredBy: '2026-12-30' })).toThrow(/qty/i);
    expect(() => createPR({ itemId: 'PP_RAFFIA', qty: 100, requiredBy: '2026-12-22' })).toThrow(/past/i);
  });

  it('TC-S61-03 convertPRtoPO copies the lines; total = 20000 × 98.50 + GST; PR becomes CONVERTED', () => {
    const { pr, po } = makePo();
    expect(po.poNo).toBe('PLM/PO/26-27/0001');
    expect(po.postFacto).toBe(false);
    expect(po.status).toBe('OPEN');
    expect(po.prId).toBe(pr.id);
    expect(po.lines).toEqual([{ itemId: 'PP_RAFFIA', qty: 20000, uom: 'kg', rate: 98.5, gstRate: 18, receivedQty: 0 }]);
    const t = poTotals(po);
    expect(t.taxable).toBe(1970000);
    expect(t.gst).toBe(354600);
    expect(t.total).toBe(2324600);
    expect(getDb().purchaseRequests[pr.id].status).toBe('CONVERTED');
    expect(getDb().purchaseRequests[pr.id].poId).toBe(po.id);
  });

  it('TC-S61-04 converting the same PR twice throws AlreadyConvertedError', () => {
    const { s, pr } = makePo();
    expect(() => convertPRtoPO(pr.id, { supplierId: s.id, rate: 98.5, gstRate: 18 })).toThrow(AlreadyConvertedError);
  });

  it('TC-S61-07 a normal PO is postFacto:false; a scrap PO keeps postFacto:true in the list', () => {
    const { po } = makePo();
    transact((db) => {
      const scrap: PurchaseOrder = { ...po, id: 'po_scrap', poNo: 'PLM/PO/26-27/0099', postFacto: true, status: 'CLOSED', prId: undefined };
      db.purchaseOrders[scrap.id] = scrap;
    });
    const rows = listPurchaseOrders();
    expect(rows.find((r) => r.id === po.id)!.postFacto).toBe(false);
    expect(rows.find((r) => r.id === 'po_scrap')!.postFacto).toBe(true);
  });

  it('only PO / PH can convert, and rate must be positive', () => {
    asRole('PO', 'PLM');
    const s = supplier();
    const pr = createPR({ itemId: 'PP_RAFFIA', qty: 100, requiredBy: '2026-12-30' });
    expect(() => convertPRtoPO(pr.id, { supplierId: s.id, rate: 0, gstRate: 18 })).toThrow(/rate/i);
    asRole('SK', 'PLM');
    expect(() => convertPRtoPO(pr.id, { supplierId: s.id, rate: 90, gstRate: 18 })).toThrow(/role/i);
  });
});

describe('S-62 GRN against PO at the gate', () => {
  it('TC-S62-01 (U) gate list offers only OPEN / PARTLY_RECEIVED POs of this plant', () => {
    const { po } = makePo(10000);
    transact((db) => {
      db.purchaseOrders.c = { ...po, id: 'c', poNo: 'X/1', status: 'CLOSED' };
      db.purchaseOrders.p = { ...po, id: 'p', poNo: 'X/2', status: 'PARTLY_RECEIVED' };
      db.purchaseOrders.x = { ...po, id: 'x', poNo: 'X/3', plant: 'PLX' };
      db.purchaseOrders.f = { ...po, id: 'f', poNo: 'X/4', postFacto: true };
    });
    expect(listOpenPosForGate().map((p) => p.id).sort()).toEqual([po.id, 'p'].sort());
  });

  it('TC-S62-02 truckIn against a PO links the gate pass to the PO; no scrap receipt', () => {
    const { po, s } = makePo(10000);
    asRole('GS', 'PLM');
    const gp = truckInAgainstPo({ poId: po.id, vehicle: 'UK06AB1234', driverName: 'Ramesh Kumar', driverMobile: '9876543210' });
    expect(gp.type).toBe('INWARD');
    expect(gp.status).toBe('INSIDE');
    expect(gp.refType).toBe('PO');
    expect(gp.refId).toBe(po.id);
    expect(gp.partyId).toBe(s.id);
    expect(gp.passNo).toBe('PLM/GPI/26-27/0001');
    expect(Object.keys(getDb().scrapReceipts)).toHaveLength(0);
  });

  it('TC-S62-03 PO 10,000 kg, GRN of 10,500 is allowed → CLOSED', () => {
    const { po } = makePo(10000);
    asRole('SK', 'PLM');
    const grn = createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 10500 }] });
    expect(grn.grnNo).toBe('PLM/GRN/26-27/0001');
    expect(getDb().purchaseOrders[po.id].status).toBe('CLOSED');
  });

  it('TC-S62-04 PO 10,000 kg, GRN of 10,501 throws OverReceiptError (nothing posted)', () => {
    const { po } = makePo(10000);
    asRole('SK', 'PLM');
    expect(() => createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 10501 }] })).toThrow(OverReceiptError);
    expect(getStock({ itemId: 'PP_RAFFIA' })).toBe(0);
    expect(Object.keys(getDb().grns)).toHaveLength(0);
  });

  it('TC-S62-05 GRN of 6,000 → +6,000 in RM Store, QC PENDING; PO PARTLY_RECEIVED, balance 4,000', () => {
    const { po } = makePo(10000);
    asRole('GS', 'PLM');
    const gp = truckInAgainstPo({ poId: po.id, vehicle: 'UK06AB1234', driverName: 'Ramesh Kumar' });
    asRole('SK', 'PLM');
    const grn = createGrn({ poId: po.id, gatePassId: gp.id, lines: [{ itemId: 'PP_RAFFIA', qty: 6000 }] });
    expect(grn.zoneId).toBe('PLM-RM_STORE');
    expect(grn.qcStatus).toBe('PENDING');
    expect(grn.gatePassId).toBe(gp.id);
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE' })).toBe(6000);
    const lot = getDb().lots[grn.lines[0].lotId!];
    expect(lot).toMatchObject({ source: 'GRN', qcStatus: 'PENDING', blocked: true, qty: 6000 });
    const v = getPurchaseOrderView(po.id);
    expect(v.po.status).toBe('PARTLY_RECEIVED');
    expect(v.lines[0].balance).toBe(4000);
  });

  it('TC-S62-06 then a GRN of 4,000 closes the PO', () => {
    const { po } = makePo(10000);
    asRole('SK', 'PLM');
    createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 6000 }] });
    createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 4000 }] });
    expect(getDb().purchaseOrders[po.id].status).toBe('CLOSED');
    expect(getDb().purchaseOrders[po.id].lines[0].receivedQty).toBe(10000);
  });

  it('TC-S62-07 a GRN against a CLOSED PO throws PoClosedError', () => {
    const { po } = makePo(10000);
    asRole('SK', 'PLM');
    createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 10000 }] });
    expect(() => createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 1 }] })).toThrow(PoClosedError);
  });
});
