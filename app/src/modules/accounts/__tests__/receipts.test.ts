import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const statementOf = (accountId: string) => api.accounts.statement({ accountId });
const party = (id: string) => statementOf(api.accounts.partyAccountId(id));

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

/** A Tax invoice for C-01: qty kg RPSF × ₹98 + 18% GST (1,000 kg → ₹1,15,640). */
async function invoiced(qty = 1000, customerId = 'C-01') {
  const so = await confirmedSO(qty, customerId);
  const d = await dispatchFifo(so.id, qty);
  const inv = await api.sales.createInvoice(d.id);
  asRole('AC');
  return inv;
}

describe('MP-07 Receipt vouchers', () => {
  it('TC-MP07-08 a Receipt voucher fully adjusting an invoice posts Dr Bank, Cr customer and clears the invoice', async () => {
    const inv = await invoiced();
    expect(inv.total).toBe(115640);

    const v = await api.accounts.createReceipt({
      partyId: 'C-01', date: '2026-12-23', mode: 'NEFT', reference: 'UTR777', amount: 115640,
      adjustments: [{ invoiceId: inv.id, amount: 115640 }],
    });
    expect(v).toMatchObject({ type: 'RV', no: 'PLX/RV/26-27/0001', status: 'POSTED', receipt: { partyId: 'C-01', mode: 'NEFT', reference: 'UTR777', onAccount: 0 } });

    const cust = await party('C-01');
    expect(cust.rows[1]).toMatchObject({ debit: 0, credit: 115640, sourceType: 'RV', voucherNo: 'PLX/RV/26-27/0001', href: `/accounts/vouchers/${v.id}` });
    expect(cust.closing).toBe(0);
    expect((await statementOf(std('BANK'))).closing).toBe(115640);
    expect(await api.accounts.invoiceBalance(inv.id)).toMatchObject({ total: 115640, received: 115640, outstanding: 0 });
    expect(await api.accounts.openInvoices('C-01')).toEqual([]);
  });
});

describe('MP-07 Receipt vouchers: adjusting', () => {
  it('TC-MP07-09 one receipt settles two invoices in part and keeps the rest on account', async () => {
    const a = await invoiced(1000); // 1,15,640
    const b = await invoiced(500); // 57,820
    expect((await api.accounts.openInvoices('C-01')).map((x) => [x.invoiceNo, x.outstanding])).toEqual([[a.invoiceNo, 115640], [b.invoiceNo, 57820]]);

    const v = await api.accounts.createReceipt({
      partyId: 'C-01', date: '2026-12-23', mode: 'CHEQUE', reference: 'CHQ 4411', amount: 150000,
      adjustments: [{ invoiceId: a.id, amount: 115640 }, { invoiceId: b.id, amount: 20000 }],
    });
    expect(v.receipt?.onAccount).toBe(14360);
    expect(await api.accounts.invoiceBalance(b.id)).toMatchObject({ received: 20000, outstanding: 37820 });
    expect((await api.accounts.openInvoices('C-01')).map((x) => x.invoiceNo)).toEqual([b.invoiceNo]);
    expect((await party('C-01')).closing).toBe(115640 + 57820 - 150000);
  });

  it('TC-MP07-10 a receipt left fully on account touches no invoice', async () => {
    const a = await invoiced(1000);
    const v = await api.accounts.createReceipt({ partyId: 'C-01', date: '2026-12-23', mode: 'CASH', amount: 5000 });
    expect(v.receipt).toMatchObject({ adjustments: [], onAccount: 5000 });
    expect(v.receipt?.reference).toBeUndefined();
    expect((await statementOf(std('CASH'))).closing).toBe(5000);
    expect(await api.accounts.invoiceBalance(a.id)).toMatchObject({ received: 0, outstanding: 115640 });
  });

  it('TC-MP07-11 a receipt cannot over-adjust an invoice, nor adjust more than it brings in; nothing posts', async () => {
    const a = await invoiced(1000);
    await api.accounts.createReceipt({ partyId: 'C-01', date: '2026-12-23', mode: 'UPI', reference: 'U1', amount: 100000, adjustments: [{ invoiceId: a.id, amount: 100000 }] });
    await expect(api.accounts.createReceipt({
      partyId: 'C-01', date: '2026-12-23', mode: 'UPI', reference: 'U2', amount: 20000, adjustments: [{ invoiceId: a.id, amount: 15640.01 }],
    })).rejects.toMatchObject({ code: 'OVER_ADJUSTED' });
    const b = await invoiced(500);
    await expect(api.accounts.createReceipt({
      partyId: 'C-01', date: '2026-12-23', mode: 'UPI', reference: 'U3', amount: 10000, adjustments: [{ invoiceId: b.id, amount: 10000.5 }],
    })).rejects.toMatchObject({ code: 'OVER_ADJUSTED' });
    expect(await api.accounts.vouchers({ type: 'RV' })).toHaveLength(1);
    expect((await statementOf(std('BANK'))).closing).toBe(100000);
  });

  it('TC-MP07-12 refusals: bank mode without reference, a supplier, another party\'s or a cancelled invoice, a non-accountant', async () => {
    const a = await invoiced(1000);
    const base = { partyId: 'C-01', date: '2026-12-23', mode: 'NEFT' as const, reference: 'UTR1', amount: 1000 };
    await expect(api.accounts.createReceipt({ ...base, reference: '' })).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'reference' } });
    const sup = await api.parties.create({ name: 'Kumaon Transport', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: false });
    await expect(api.accounts.createReceipt({ ...base, partyId: sup.id })).rejects.toMatchObject({ code: 'VALIDATION', details: { field: 'partyId' } });
    await expect(api.accounts.createReceipt({ ...base, partyId: 'C-02', adjustments: [{ invoiceId: a.id, amount: 1000 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    asRole('SD');
    await expect(api.accounts.createReceipt(base)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await api.sales.cancelInvoice(a.id, 'Duplicate');
    asRole('AC');
    await expect(api.accounts.createReceipt({ ...base, adjustments: [{ invoiceId: a.id, amount: 1000 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await api.accounts.invoiceBalance(a.id)).toMatchObject({ status: 'CANCELLED', outstanding: 0 });
    expect(await api.accounts.vouchers({ type: 'RV' })).toHaveLength(0);
  });

  it('TC-MP07-13 a scrap buyer pays against a Scrap sale invoice', async () => {
    asRole('SK');
    const buyerId = (await api.sales.scrapBuyers())[0].id;
    const { invoice } = await api.sales.createScrapSale({ buyerId, lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg: 1100, rate: 18 }], vehicleNo: 'UK06AB1234' });
    asRole('AC');
    expect((await api.accounts.openInvoices(buyerId)).map((x) => x.invoiceNo)).toContain(invoice.invoiceNo);
    await api.accounts.createReceipt({ partyId: buyerId, date: '2026-12-23', mode: 'CASH', amount: 23364, adjustments: [{ invoiceId: invoice.id, amount: 23364 }] });
    expect(await api.accounts.invoiceBalance(invoice.id)).toMatchObject({ received: 23364, outstanding: 0 });
    expect((await party(buyerId)).closing).toBe(0);
  });

  it('TC-MP07-14 cancelling an invoice with receipts reverses it and releases the receipts to on account (review fix)', async () => {
    const a = await invoiced(1000); // 1,15,640
    const b = await invoiced(500); // 57,820
    const rv = await api.accounts.createReceipt({
      partyId: 'C-01', date: '2026-12-23', mode: 'CASH', amount: 50000, adjustments: [{ invoiceId: a.id, amount: 30000 }, { invoiceId: b.id, amount: 10000 }],
    });
    asRole('SD');
    await api.sales.cancelInvoice(a.id, 'Wrong rate');
    expect((await api.sales.invoice(a.id)).status).toBe('CANCELLED');
    asRole('AC');
    const after = await api.accounts.voucher(rv.id);
    expect(after.status).toBe('POSTED');
    expect(after.receipt).toMatchObject({ onAccount: 40000, adjustments: [expect.objectContaining({ invoiceId: b.id, amount: 10000 })] });
    expect(after.receipt!.released).toEqual([expect.objectContaining({ invoiceId: a.id, invoiceNo: a.invoiceNo, amount: 30000 })]);
    expect(await api.accounts.invoiceBalance(a.id)).toMatchObject({ status: 'CANCELLED', received: 0, outstanding: 0, receipts: [] });
    expect(await api.accounts.invoiceBalance(b.id)).toMatchObject({ received: 10000, outstanding: 47820 });
    // The statement: invoice b less the whole receipt.
    expect((await party('C-01')).closing).toBe(57820 - 50000);
    expect((await statementOf(std('CASH'))).closing).toBe(50000);
  });
});
