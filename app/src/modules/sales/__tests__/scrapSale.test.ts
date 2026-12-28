import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '@/api';
import { getStock } from '@/lib/stock';
import { getDb } from '@/store/db';
import { asRole, freezeTime, loadFixture } from '@/test/helpers';
import { gateOut } from './fulfil.helpers';

const YARD = 'PLX-SCRAP_YARD';
beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SK' }));

const buyerId = async () => (await api.sales.scrapBuyers())[0].id;
const sell = async (kg = 1100, rate = 18) => api.sales.createScrapSale({ buyerId: await buyerId(), lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg, rate }], vehicleNo: 'UK06AB1234' });

describe('S-76 scrap sales', () => {
  it('TC-S76-01 (api) scrap buyers are customers of kind SCRAP_BUYER, kept out of the customer list', async () => {
    const buyers = await api.sales.scrapBuyers();
    expect(buyers.length).toBeGreaterThan(0);
    expect(buyers.every((b) => b.kind === 'SCRAP_BUYER')).toBe(true);
    asRole('SD');
    expect((await api.sales.customers()).some((c) => c.kind === 'SCRAP_BUYER')).toBe(false);
  });

  it('TC-S76-02 1,100 kg labels/caps at ₹18.00 → ₹19,800.00 + GST', async () => {
    const { invoice } = await sell();
    expect(invoice.lines[0]).toMatchObject({ qty: 1100, rate: 18, taxable: 19800, gstRate: 18 });
    expect(invoice.taxable).toBe(19800);
    expect(invoice.cgst + invoice.sgst + invoice.igst).toBe(3564);
    expect(invoice.total).toBe(23364);
  });

  it('TC-S76-03 selling more than the Scrap Yard stock → InsufficientStockError', async () => {
    const onHand = getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD });
    await expect(sell(onHand + 1)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    // kg already promised on a pending pass counts too
    await sell(onHand - 100);
    await expect(sell(200)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
  });

  it('TC-S76-04 createScrapSale → SINV + SCRAP gate pass PENDING_APPROVAL + GATE_PASS approval', async () => {
    const { sale, invoice, gatePass, approval } = await sell();
    expect(invoice).toMatchObject({ invoiceNo: 'PLX/SINV/26-27/0001', kind: 'SCRAP', scrapSaleId: sale.id, status: 'ACTIVE' });
    expect(gatePass).toMatchObject({ type: 'SCRAP', status: 'PENDING_APPROVAL', refType: 'SCRAP_SALE', refId: sale.id, invoiceId: invoice.id, approvalId: approval.id });
    expect(gatePass.passNo).toBe('PLX/GPS/26-27/0001');
    expect(approval).toMatchObject({ type: 'GATE_PASS', refType: 'GATE_PASS', refId: gatePass.id, status: 'PENDING', keyValue: invoice.total });
    expect(sale.status).toBe('PENDING_APPROVAL');
  });

  it('TC-S76-05 before approval: no stock movement, Mark OUT disabled ("Awaiting approval")', async () => {
    const before = getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD });
    const { sale, gatePass } = await sell();
    expect(Object.values(getDb().stockMovements).some((m) => m.refId === sale.id)).toBe(false);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD })).toBe(before);
    const check = await api.sales.gatePassOutCheck(gatePass.id);
    expect(check).toMatchObject({ canMarkOut: false, reason: 'Awaiting approval' });
    asRole('GS');
    await expect(api.sales.markGatePassOut(gatePass.id)).rejects.toThrow('Awaiting approval');
    expect(() => gateOut(gatePass.id)).toThrow('Awaiting approval');
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD })).toBe(before);
  });

  it('TC-S76-06 after approval and gate OUT: Scrap Yard −1,100 kg, the pass is closed', async () => {
    const before = getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD });
    const { sale, gatePass, approval } = await sell();
    asRole('PH');
    await api.approvals.approve(approval.id);
    expect(getDb().gatePasses[gatePass.id].status).toBe('APPROVED');
    expect(getDb().scrapSales[sale.id].status).toBe('APPROVED');
    expect((await api.sales.gatePassOutCheck(gatePass.id)).canMarkOut).toBe(true);
    asRole('GS');
    await api.sales.markGatePassOut(gatePass.id);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD })).toBe(before - 1100);
    expect(getDb().gatePasses[gatePass.id].status).toBe('CLOSED');
    expect(getDb().scrapSales[sale.id].status).toBe('CLOSED');
    const mv = Object.values(getDb().stockMovements).filter((m) => m.refType === 'SCRAP_SALE' && m.refId === sale.id);
    expect(mv.reduce((s, m) => s + m.qty, 0)).toBe(-1100);
  });

  it('TC-S76-06 a gate lane emitting gate.out itself also moves the stock once', async () => {
    const before = getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD });
    const { gatePass, approval } = await sell();
    asRole('PH');
    await api.approvals.approve(approval.id);
    gateOut(gatePass.id);
    gateOut(gatePass.id);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD })).toBe(before - 1100);
  });

  it('TC-S76-07 approval rejected → scrap invoice cancelled, no stock movement', async () => {
    const before = getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD });
    const { sale, invoice, gatePass, approval } = await sell();
    asRole('PH');
    await api.approvals.reject(approval.id, 'Rate too low');
    expect(getDb().invoices[invoice.id].status).toBe('CANCELLED');
    expect(getDb().gatePasses[gatePass.id].status).toBe('REJECTED');
    expect(getDb().scrapSales[sale.id].status).toBe('REJECTED');
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: YARD })).toBe(before);
    expect((await api.sales.gatePassOutCheck(gatePass.id)).canMarkOut).toBe(false);
    // the kg is free again
    asRole('SK');
    await expect(sell(before)).resolves.toBeTruthy();
  });

  it('TC-S76-08 scrapRevenueMTD totals taxable value of scrap invoices closed this month', async () => {
    const base = await api.sales.scrapRevenueMTD();
    const a = await sell(1100, 18);
    const b = await sell(500, 20);
    asRole('PH');
    await api.approvals.approve(a.approval.id);
    await api.approvals.approve(b.approval.id);
    expect(await api.sales.scrapRevenueMTD()).toBe(base);
    gateOut(a.gatePass.id);
    expect(await api.sales.scrapRevenueMTD()).toBe(base + 19800);
    freezeTime('2027-01-02T10:00:00+05:30');
    gateOut(b.gatePass.id);
    expect(await api.sales.scrapRevenueMTD()).toBe(10000);
  });
});
