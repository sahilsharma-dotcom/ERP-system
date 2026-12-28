import { checkReceipt, fabricKg, fabricMetres, fabricRequired, materialCheck, poStatusFor, proStages, toBales } from '../logic';
import { OverReceiptError } from '../errors';

describe('S-60 UOM conversions', () => {
  it('TC-S60-06 fabricKg(1000 m, 0.6 m, 70 GSM) = 42.0 kg', () => {
    expect(fabricKg(1000, 0.6, 70)).toBe(42);
  });
  it('TC-S60-07 fabricMetres(42 kg, 0.6, 70) = 1000 m (inverse)', () => {
    expect(fabricMetres(42, 0.6, 70)).toBe(1000);
    expect(fabricMetres(fabricKg(750, 0.9, 120), 0.9, 120)).toBe(750);
  });
  it('TC-S60-08 toBales(10000, 500) = 20 bales, 0 loose', () => {
    expect(toBales(10000, 500)).toEqual({ bales: 20, loose: 0 });
  });
  it('TC-S60-09 toBales(10250, 500) / (10250, 1000)', () => {
    expect(toBales(10250, 500)).toEqual({ bales: 20, loose: 250 });
    expect(toBales(10250, 1000)).toEqual({ bales: 10, loose: 250 });
  });
});

describe('S-63 production order maths', () => {
  it('TC-S63-05 fabricRequired(10000, 0.6, 0.74, 70) = 621.6 kg', () => {
    expect(fabricRequired(10000, 0.6, 0.74, 70)).toBe(621.6);
  });
  it('TC-S63-09 an order with Laminated: No has no Lamination stage', () => {
    expect(proStages(true)).toEqual(['FABRIC', 'LAMINATION', 'PRINTING', 'STITCHING', 'BALED']);
    expect(proStages(false)).toEqual(['FABRIC', 'PRINTING', 'STITCHING', 'BALED']);
  });
  it('material check: shortfall vs OK', () => {
    expect(materialCheck(621.6, 400)).toEqual({ required: 621.6, available: 400, shortfall: 221.6, ok: false });
    expect(materialCheck(621.6, 700)).toMatchObject({ shortfall: 0, ok: true });
  });
});

describe('S-62 receipt tolerance', () => {
  it('TC-S62-03 PO 10,000 kg, GRN 10,500 is allowed (exactly +5%)', () => {
    expect(() => checkReceipt(10000, 0, 10500)).not.toThrow();
  });
  it('TC-S62-04 PO 10,000 kg, GRN 10,501 throws OverReceiptError', () => {
    expect(() => checkReceipt(10000, 0, 10501)).toThrow(OverReceiptError);
    expect(() => checkReceipt(10000, 6000, 4501)).toThrow(OverReceiptError);
  });
  it('PO status from received quantities', () => {
    expect(poStatusFor([{ qty: 10, receivedQty: 0 }])).toBe('OPEN');
    expect(poStatusFor([{ qty: 10, receivedQty: 6 }])).toBe('PARTLY_RECEIVED');
    expect(poStatusFor([{ qty: 10, receivedQty: 10 }, { qty: 5, receivedQty: 5.2 }])).toBe('CLOSED');
    expect(poStatusFor([{ qty: 10, receivedQty: 10 }, { qty: 5, receivedQty: 0 }])).toBe('PARTLY_RECEIVED');
  });
});
