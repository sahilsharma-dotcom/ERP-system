import { getDb, transact } from '@/store/db';
import { emit } from '@/lib/events';
import { asRole } from '@/test/helpers';
import { getStock, listMovements } from '@/lib/stock';
import { getProductionOrderView, listProductionOrders, openProsForMachine, pickableStock } from '../pro.service';
import { confirmSo, line, logShift, opening, standardSo, STD_SPEC } from './proFixtures';

beforeEach(() => asRole('PH', 'PLM'));

describe('S-63 MTO production order', () => {
  it('TC-S63-01 confirming an SO with an MTO bag line creates PLM/PRO/26-27/0001, linked, PLANNED', () => {
    const so = standardSo();
    const pros = Object.values(getDb().productionOrders);
    expect(pros).toHaveLength(1);
    const pro = pros[0];
    expect(pro.proNo).toBe('PLM/PRO/26-27/0001');
    expect(pro).toMatchObject({ soId: so.id, soLineId: so.lines[0].id, status: 'PLANNED', qtyBags: 10000, itemId: 'CEMENT_BAG_50_PRINTED' });
    expect(pro.bagSpec).toEqual(STD_SPEC);
    expect(getDb().salesOrders[so.id].lines[0].productionOrderId).toBe(pro.id);
  });

  it('TC-S63-02 an SO with only MTS items creates no production order', () => {
    confirmSo([line('SUGAR_BAG_50', 5000), line('FIBC_1000', 100)]);
    expect(Object.values(getDb().productionOrders)).toHaveLength(0);
  });

  it('TC-S63-03 an SO with 2 MTO lines → 2 production orders, one per line', () => {
    const so = confirmSo([line('CEMENT_BAG_50_PRINTED', 10000, STD_SPEC), line('SUGAR_BAG_50', 2000), line('BOPP_BAG_25', 5000, { ...STD_SPEC, widthMm: 500, lengthMm: 800, laminated: false })]);
    const pros = Object.values(getDb().productionOrders).sort((a, b) => a.proNo.localeCompare(b.proNo));
    expect(pros.map((p) => p.soLineId)).toEqual([so.lines[0].id, so.lines[2].id]);
    expect(pros.map((p) => p.proNo)).toEqual(['PLM/PRO/26-27/0001', 'PLM/PRO/26-27/0002']);
  });

  it('re-emitting so.confirmed does not duplicate orders', () => {
    const so = standardSo();
    transact(() => emit('so.confirmed', { soId: so.id }));
    expect(listProductionOrders()).toHaveLength(1);
  });

  it('TC-S63-09 Laminated: No hides the Lamination stage in the view', () => {
    confirmSo([line('CEMENT_BAG_50_PRINTED', 10000, { ...STD_SPEC, laminated: false })]);
    const v = getProductionOrderView(listProductionOrders()[0].id);
    expect(v.stages.map((s) => s.stage)).toEqual(['FABRIC', 'PRINTING', 'STITCHING', 'BALED']);
  });

  it('view: 10,000 bags = 20 bales, fabric 621.6 kg required, material check vs plain fabric stock', () => {
    standardSo();
    opening('FABRIC', 400, 'WIP', 'FAB_24_70_NAT');
    const v = getProductionOrderView(listProductionOrders()[0].id);
    expect(v.bales).toEqual({ bales: 20, loose: 0 });
    expect(v.material).toMatchObject({ required: 621.6, available: 400, shortfall: 221.6, ok: false });
    expect(v.stages.find((s) => s.stage === 'FABRIC')!.required).toBe(621.6);
    expect(v.stages.find((s) => s.stage === 'PRINTING')!.required).toBe(10000);
  });

  it('TC-S63-11 logging 4,000 printed bags against the PRO → Printing 4,000 / 10,000, IN_PROGRESS', () => {
    const so = standardSo();
    const pro = listProductionOrders()[0];
    opening('LAM_FABRIC', 2000);
    logShift('PR-01', { itemId: 'LAM_FABRIC', kg: 260 }, { itemId: 'PRINTED_FABRIC', kg: 250, pieces: 4000 }, pro.id);
    const v = getProductionOrderView(pro.id);
    expect(v.pro.status).toBe('IN_PROGRESS');
    expect(v.stages.find((s) => s.stage === 'PRINTING')).toMatchObject({ done: 4000, required: 10000 });
    expect(getDb().salesOrders[so.id].status).toBe('IN_PRODUCTION');
  });

  it('TC-S63-12 printing above the remaining qty is allowed with overProduced: 1,000', () => {
    standardSo();
    const pro = listProductionOrders()[0];
    opening('LAM_FABRIC', 2000);
    logShift('PR-01', { itemId: 'LAM_FABRIC', kg: 260 }, { itemId: 'PRINTED_FABRIC', kg: 250, pieces: 4000 }, pro.id);
    logShift('PR-02', { itemId: 'LAM_FABRIC', kg: 450 }, { itemId: 'PRINTED_FABRIC', kg: 440, pieces: 7000 }, pro.id);
    const p = getDb().productionOrders[pro.id];
    expect(p.progress.PRINTING).toBe(11000);
    expect(p.overProduced?.PRINTING).toBe(1000);
    expect(p.status).toBe('IN_PROGRESS');
  });

  it('bag stages without pieces convert kg → bags by fabric per bag', () => {
    standardSo();
    const pro = listProductionOrders()[0];
    opening('PRINTED_FABRIC', 1000);
    logShift('CS-02', { itemId: 'PRINTED_FABRIC', kg: 70 }, { itemId: 'BAGS_LOOSE', kg: 62.16 }, pro.id);
    expect(getDb().productionOrders[pro.id].progress.STITCHING).toBe(1000);
  });

  it('TC-S63-13 baled qty reaching 10,000 → PRO COMPLETED and the SO line READY', () => {
    const so = standardSo();
    const pro = listProductionOrders()[0];
    opening('BAGS_LOOSE', 1000);
    logShift('BL-01', { itemId: 'BAGS_LOOSE', kg: 400 }, { itemId: 'CEMENT_BAG_50_PRINTED', kg: 373.2, pieces: 6000 }, pro.id);
    expect(getDb().productionOrders[pro.id].status).toBe('IN_PROGRESS');
    logShift('BL-01', { itemId: 'BAGS_LOOSE', kg: 260 }, { itemId: 'CEMENT_BAG_50_PRINTED', kg: 248.8, pieces: 4000 }, pro.id);
    expect(getDb().productionOrders[pro.id].status).toBe('COMPLETED');
    const sl = getDb().salesOrders[so.id].lines[0];
    expect(sl.status).toBe('READY');
    expect(sl.producedQty).toBe(10000);
    expect(getDb().salesOrders[so.id].status).toBe('READY');
  });

  it('logging against a PRO on a stage that cannot carry one is rejected', () => {
    standardSo();
    const pro = listProductionOrders()[0];
    opening('MIX_COMPOUND', 1000);
    expect(() => logShift('TL-01', { itemId: 'MIX_COMPOUND', kg: 100 }, { itemId: 'TAPE', gradeId: 'TAPE_NAT', kg: 97 }, pro.id)).toThrow(/production order/i);
    expect(Object.values(getDb().shiftLogs)).toHaveLength(0);
  });

  it('openProsForMachine: listed for Printing / Stitching machines, empty for a Tape Line', () => {
    standardSo();
    expect(openProsForMachine('PLM-PR-01').map((p) => p.proNo)).toEqual(['PLM/PRO/26-27/0001']);
    expect(openProsForMachine('PLM-CS-03')).toHaveLength(1);
    expect(openProsForMachine('PLM-TL-01')).toEqual([]);
  });
});

describe('S-64 make-to-stock packaging', () => {
  it('TC-S64-01 a loom log with no PRO puts fabric in WIP as free stock', () => {
    opening('TAPE', 500, 'WIP', 'TAPE_NAT');
    const log = logShift('CL-05', { itemId: 'TAPE', gradeId: 'TAPE_NAT', kg: 300 }, { itemId: 'FABRIC', gradeId: 'FAB_24_70_NAT', kg: 295 });
    const mv = listMovements({ itemId: 'FABRIC' }).filter((m) => m.refId === log.id);
    expect(mv).toHaveLength(1);
    expect(mv[0].zoneId).toBe('PLM-WIP');
    expect(mv[0].reservedFor).toBeUndefined();
    expect(getStock({ itemId: 'FABRIC', zoneId: 'PLM-WIP', reservedFor: null })).toBe(295);
  });

  it('TC-S64-02 MTO baling output is FG stock reserved for the SO line', () => {
    const so = standardSo();
    const pro = listProductionOrders()[0];
    opening('BAGS_LOOSE', 1000);
    const log = logShift('BL-01', { itemId: 'BAGS_LOOSE', kg: 260 }, { itemId: 'CEMENT_BAG_50_PRINTED', kg: 248.8, pieces: 4000 }, pro.id);
    const line = so.lines[0].id;
    expect(getStock({ itemId: 'CEMENT_BAG_50_PRINTED', zoneId: 'PLM-FG_GODOWN', reservedFor: line })).toBe(4000);
    expect(getStock({ itemId: 'CEMENT_BAG_50_PRINTED', zoneId: 'PLM-FG_GODOWN', reservedFor: null })).toBe(0);
    expect(getDb().lots[log.lotId!].reservedFor).toBe(line);
  });

  it('TC-S64-04 picking for another customer does not offer reserved stock', () => {
    const so = standardSo();
    const pro = listProductionOrders()[0];
    opening('BAGS_LOOSE', 1000);
    opening('CEMENT_BAG_50_PRINTED', 1500, 'FG_GODOWN');
    logShift('BL-01', { itemId: 'BAGS_LOOSE', kg: 260 }, { itemId: 'CEMENT_BAG_50_PRINTED', kg: 248.8, pieces: 4000 }, pro.id);
    expect(pickableStock('CEMENT_BAG_50_PRINTED', 'sol_other')).toBe(1500);
    expect(pickableStock('CEMENT_BAG_50_PRINTED', so.lines[0].id)).toBe(5500);
  });
});

describe('packaging seeds', () => {
  it('demo fixture: MTO orders with production orders, one in progress; laminators fixture has POs and a pending RM GRN', async () => {
    const { loadFixture } = await import('@/test/helpers');
    loadFixture('demo', { plant: 'PLM', role: 'PH' });
    const pros = listProductionOrders();
    expect(pros.length).toBeGreaterThanOrEqual(2);
    const cement = pros.find((p) => p.itemId === 'CEMENT_BAG_50_PRINTED')!;
    expect(cement.status).toBe('IN_PROGRESS');
    expect(cement.progress.LAMINATION).toBe(10000);
    expect(cement.progress.PRINTING).toBe(6500);
    loadFixture('laminators', { plant: 'PLM', role: 'PH' });
    const pos = Object.values(getDb().purchaseOrders).filter((p) => p.plant === 'PLM');
    expect(new Set(pos.map((p) => p.status))).toEqual(new Set(['OPEN', 'PARTLY_RECEIVED', 'CLOSED']));
    expect(Object.values(getDb().grns).filter((g) => g.qcStatus === 'PENDING')).toHaveLength(1);
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE', available: true })).toBe(88000);
  });
});
