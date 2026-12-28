import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '@/api';
import { getDb } from '@/store/db';
import { asRole, loadFixture } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from './fulfil.helpers';

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

async function invoiced(customerId: string, qty = 5000) {
  const so = await confirmedSO(qty, customerId);
  const d = await dispatchFifo(so.id, qty);
  return { so, d, inv: await api.sales.createInvoice(d.id) };
}

describe('S-75 tax invoice', () => {
  it('TC-S75-01 intra-state (C-01): 5,000 kg × ₹98 @18% → CGST + SGST', async () => {
    const { inv } = await invoiced('C-01');
    expect(inv).toMatchObject({ kind: 'TAX', taxable: 490000, cgst: 44100, sgst: 44100, igst: 0, total: 578200, roundOff: 0, placeOfSupply: '05' });
    expect(inv.invoiceNo).toBe('PLX/INV/26-27/0001');
    expect(inv.amountInWords).toBe('Rupees Five Lakh Seventy-Eight Thousand Two Hundred Only');
  });

  it('TC-S75-02 inter-state (C-02) → IGST only', async () => {
    const { inv } = await invoiced('C-02');
    expect(inv).toMatchObject({ igst: 88200, cgst: 0, sgst: 0, total: 578200, placeOfSupply: '09' });
  });

  it('TC-S75-03 the place of supply is the SHIPPING state (C-01 billed in UK, shipped to UP)', async () => {
    const c = await api.sales.customer('C-01');
    await api.sales.updateCustomer('C-01', {
      name: c.name, gstin: c.gstin, billingAddress: c.billingAddress!, shippingSameAsBilling: false,
      shippingAddress: { line1: 'Godown 4, Transport Nagar', city: 'Bareilly', stateCode: '09' }, paymentTermsDays: c.paymentTermsDays,
    });
    const { inv } = await invoiced('C-01');
    expect(inv.placeOfSupply).toBe('09');
    expect(inv).toMatchObject({ igst: 88200, cgst: 0, sgst: 0 });
  });

  it('TC-S75-07 HSN and GST rate per line come from the item master', async () => {
    const { inv } = await invoiced('C-01', 1000);
    const item = getDb().items.RPSF;
    expect(inv.lines).toEqual([expect.objectContaining({ itemId: 'RPSF', gradeId: 'SOLID_BLACK', hsn: item.hsn, gstRate: item.gstRate, qty: 1000, rate: 98, taxable: 98000 })]);
  });

  it('TC-S75-08 the mock e-way bill no. is 12 digits and unique per invoice; IRN is a placeholder', async () => {
    const a = (await invoiced('C-01', 1000)).inv;
    const b = (await invoiced('C-02', 1000)).inv;
    expect(a.ewayBillNo).toMatch(/^\d{12}$/);
    expect(b.ewayBillNo).toMatch(/^\d{12}$/);
    expect(a.ewayBillNo).not.toBe(b.ewayBillNo);
    expect(a.irn).toMatch(/^[0-9a-f]{64}$/);
  });

  it('TC-S75-11 the invoice links dispatch, GPO and SO; fully billed SO → INVOICED', async () => {
    const so = await confirmedSO(10000);
    const d1 = await dispatchFifo(so.id, 4000);
    const i1 = await api.sales.createInvoice(d1.id);
    expect(i1).toMatchObject({ dispatchId: d1.id, gatePassId: d1.gatePassId, soId: so.id });
    expect(getDb().dispatches[d1.id].invoiceId).toBe(i1.id);
    expect(getDb().gatePasses[d1.gatePassId]).toMatchObject({ invoiceId: i1.id, ewayBillNo: i1.ewayBillNo });
    expect((await api.sales.order(so.id)).status).toBe('PARTLY_DISPATCHED');
    const d2 = await dispatchFifo(so.id, 6000);
    expect((await api.sales.order(so.id)).status).toBe('DISPATCHED');
    await api.sales.createInvoice(d2.id);
    const after = await api.sales.order(so.id);
    expect(after.lines[0].invoicedQty).toBe(10000);
    expect(after.status).toBe('INVOICED');
  });

  it('TC-S75-12 invoicing the same dispatch twice → AlreadyInvoicedError', async () => {
    const { d } = await invoiced('C-01', 1000);
    await expect(api.sales.createInvoice(d.id)).rejects.toMatchObject({ code: 'ALREADY_INVOICED' });
    expect(Object.values(getDb().invoices)).toHaveLength(1);
  });

  it('TC-S75-13 (api) the register filters by customer and totals the filtered set', async () => {
    await invoiced('C-01', 1000);
    await invoiced('C-02', 2000);
    await invoiced('C-02', 500);
    const r = await api.sales.invoices({ customerId: 'C-02' });
    expect(r.rows).toHaveLength(2);
    expect(r.totals.total).toBe(r.rows.reduce((s, x) => s + x.total, 0));
    expect(r.totals.taxable).toBe(245000);
  });

  it('only Sales / PH create invoices', async () => {
    const so = await confirmedSO(1000);
    const d = await dispatchFifo(so.id, 1000);
    asRole('GS');
    await expect(api.sales.createInvoice(d.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
