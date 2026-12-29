import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';

// 5,000 kg RPSF × ₹98 @ 18% → taxable 4,90,000; CGST 44,100 + SGST 44,100 (C-01, Uttarakhand) or IGST 88,200 (C-02, UP).
const TAXABLE = 490000;
const TOTAL = 578200;

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const statementOf = (accountId: string) => api.accounts.statement({ accountId });
const party = (id: string) => statementOf(api.accounts.partyAccountId(id));

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

async function invoiced(customerId = 'C-01', qty = 5000) {
  const so = await confirmedSO(qty, customerId);
  const d = await dispatchFifo(so.id, qty);
  return api.sales.createInvoice(d.id);
}

describe('MP-07 Automatic postings from sales', () => {
  it('TC-MP07-01 a Tax invoice posts Dr customer, Cr Sales + CGST/SGST output', async () => {
    const inv = await invoiced('C-01');

    const cust = await party('C-01');
    expect(cust.rows).toEqual([expect.objectContaining({ date: inv.date, debit: TOTAL, credit: 0, voucherNo: inv.invoiceNo, sourceType: 'INV', href: `/sales/invoices/${inv.id}` })]);
    expect(cust.closing).toBe(TOTAL);
    expect((await statementOf(std('SALES'))).closing).toBe(-TAXABLE);
    expect((await statementOf(std('CGST_OUT'))).closing).toBe(-44100);
    expect((await statementOf(std('SGST_OUT'))).closing).toBe(-44100);
    expect((await statementOf(std('IGST_OUT'))).rows).toHaveLength(0);
  });
});

describe('MP-07 Automatic postings from sales (more)', () => {
  it('TC-MP07-02 an inter-state Tax invoice credits IGST output', async () => {
    await invoiced('C-02');
    expect((await statementOf(std('IGST_OUT'))).closing).toBe(-88200);
    expect((await statementOf(std('CGST_OUT'))).rows).toHaveLength(0);
    expect((await party('C-02')).closing).toBe(TOTAL);
  });

  it('TC-MP07-03 cancelling a Tax invoice writes reversing postings; both entries stay visible and net to zero', async () => {
    const inv = await invoiced('C-01');
    const cancelled = await api.sales.cancelInvoice(inv.id, 'Wrong rate');
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelReason: 'Wrong rate' });

    const cust = await party('C-01');
    expect(cust.rows).toEqual([
      expect.objectContaining({ debit: TOTAL, credit: 0, voucherNo: inv.invoiceNo }),
      expect.objectContaining({ debit: 0, credit: TOTAL, voucherNo: inv.invoiceNo, sourceType: 'INV' }),
    ]);
    expect(cust.rows[1].narration).toContain('Wrong rate');
    expect(cust.closing).toBe(0);
    for (const code of ['SALES', 'CGST_OUT', 'SGST_OUT'] as const) {
      const s = await statementOf(std(code));
      expect(s.rows).toHaveLength(2);
      expect(s.closing).toBe(0);
    }
  });

  it('TC-MP07-04 a cancel needs a reason, can happen only once, and frees the dispatch for a new invoice', async () => {
    const so = await confirmedSO(5000, 'C-01');
    const d = await dispatchFifo(so.id, 5000);
    const inv = await api.sales.createInvoice(d.id);
    await expect(api.sales.cancelInvoice(inv.id, '  ')).rejects.toMatchObject({ code: 'VALIDATION' });
    await api.sales.cancelInvoice(inv.id, 'Wrong rate');
    await expect(api.sales.cancelInvoice(inv.id, 'again')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect((await party('C-01')).rows).toHaveLength(2);

    const again = await api.sales.createInvoice(d.id);
    expect(again.invoiceNo).toBe('PLX/INV/26-27/0002');
    expect((await api.sales.order(so.id)).lines[0].invoicedQty).toBe(5000);
    expect((await party('C-01')).closing).toBe(TOTAL);
  });

  it('TC-MP07-05 a Scrap sale posts Dr scrap buyer, Cr Scrap Sales + GST', async () => {
    asRole('SK');
    const buyerId = (await api.sales.scrapBuyers())[0].id;
    const { invoice } = await api.sales.createScrapSale({ buyerId, lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg: 1100, rate: 18 }], vehicleNo: 'UK06AB1234' });
    expect(invoice.total).toBe(23364);

    const buyer = await party(buyerId);
    expect(buyer.rows).toEqual([expect.objectContaining({ debit: 23364, credit: 0, voucherNo: invoice.invoiceNo, sourceType: 'SINV', href: `/sales/invoices/${invoice.id}` })]);
    expect((await statementOf(std('SCRAP_SALES'))).closing).toBe(-19800);
    expect((await statementOf(std('SALES'))).rows).toHaveLength(0);
    const gst = (await statementOf(std('CGST_OUT'))).closing + (await statementOf(std('SGST_OUT'))).closing + (await statementOf(std('IGST_OUT'))).closing;
    expect(gst).toBe(-3564);
  });

  it('TC-MP07-06 a rejected Scrap sale cancels its invoice and reverses the posting', async () => {
    asRole('SK');
    const buyerId = (await api.sales.scrapBuyers())[0].id;
    const { approval } = await api.sales.createScrapSale({ buyerId, lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg: 1100, rate: 18 }], vehicleNo: 'UK06AB1234' });
    asRole('PH');
    await api.approvals.reject(approval.id, 'Rate too low');
    const buyer = await party(buyerId);
    expect(buyer.rows).toHaveLength(2);
    expect(buyer.closing).toBe(0);
    expect((await statementOf(std('SCRAP_SALES'))).closing).toBe(0);
  });

  it('TC-MP07-07 an invoice with a round-off posts the difference to Round Off', async () => {
    const so = await confirmedSO(1001, 'C-01', 98.33);
    const d = await dispatchFifo(so.id, 1001);
    const inv = await api.sales.createInvoice(d.id);
    expect(inv.roundOff).not.toBe(0);
    expect((await party('C-01')).closing).toBe(inv.total);
    expect((await statementOf(std('ROUND_OFF'))).closing).toBe(-inv.roundOff);
  });
});
