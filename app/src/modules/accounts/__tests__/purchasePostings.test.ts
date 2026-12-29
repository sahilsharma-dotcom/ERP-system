import { api } from '@/api';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

// Standard flow values: Clear 7675 × 33 + Green 2400 × 24 + Mixed 1500 × 16 = ₹3,34,875 GRN value; scrap GST 5%.
const GRN = 334875;
const TAX = 16743.75; // 5% of 3,34,875
const HALF_A = 8371.88; // CGST (rounded half)
const HALF_B = 8371.87; // SGST (the remainder)

const std = (code: Parameters<typeof api.accounts.std>[1]) => api.accounts.std('PLX', code);
const statementOf = (accountId: string) => api.accounts.statement({ accountId });
const supplier = (id: string) => statementOf(api.accounts.partyAccountId(id));

beforeEach(() => dealersOnly());

async function registeredBill() {
  const { id } = await toApproved({ dealerId: 'D-02' });
  return api.procurement.createBill(id, { supplierInvoiceNo: 'SP/778', supplierInvoiceDate: '2026-12-23' });
}

describe('MP-06 Automatic postings from purchases', () => {
  it('TC-MP06-01 a supplier Purchase bill posts Dr Purchases + input GST, Cr supplier', async () => {
    const bill = await registeredBill();
    expect(bill.total).toBe(GRN + TAX);

    const sup = await supplier('D-02');
    expect(sup.rows).toHaveLength(1);
    expect(sup.rows[0]).toMatchObject({ date: bill.date, debit: 0, credit: GRN + TAX, voucherNo: 'PLX/PB/26-27/0001' });
    expect(sup.closing).toBe(-(GRN + TAX));

    expect((await statementOf(std('PURCHASES'))).closing).toBe(GRN);
    expect((await statementOf(std('CGST_IN'))).closing).toBe(HALF_A);
    expect((await statementOf(std('SGST_IN'))).closing).toBe(HALF_B);
    expect((await statementOf(std('IGST_IN'))).rows).toHaveLength(0);
  });

  it('TC-MP06-02 a Self-invoice under RCM posts the RCM liability and the matching input credit', async () => {
    const { id } = await toApproved({ dealerId: 'D-01' }); // unregistered, Uttarakhand
    const bill = await api.procurement.createBill(id);
    expect(bill).toMatchObject({ kind: 'SELF_INVOICE', rcm: true, total: GRN });

    const sup = await supplier('D-01');
    expect(sup.rows).toEqual([expect.objectContaining({ credit: GRN, debit: 0, voucherNo: 'PLX/SIV/26-27/0001', sourceType: 'SIV' })]);
    expect((await statementOf(std('PURCHASES'))).closing).toBe(GRN);
    expect((await statementOf(std('RCM_PAYABLE'))).closing).toBe(-TAX);
    expect((await statementOf(std('CGST_IN'))).closing).toBe(HALF_A);
    expect((await statementOf(std('SGST_IN'))).closing).toBe(HALF_B);
  });

  it('TC-MP06-03 an inter-state RCM Self-invoice takes IGST input against RCM payable', async () => {
    const { id } = await toApproved({ dealerId: 'D-03' }); // unregistered, Uttar Pradesh
    await api.procurement.createBill(id);
    expect((await statementOf(std('IGST_IN'))).closing).toBe(TAX);
    expect((await statementOf(std('RCM_PAYABLE'))).closing).toBe(-TAX);
    expect((await statementOf(std('CGST_IN'))).rows).toHaveLength(0);
    expect((await supplier('D-03')).closing).toBe(-GRN);
  });

  it('TC-MP06-04 a bank payment on a bill posts Dr supplier, Cr Bank and appears as a Payment voucher', async () => {
    const bill = await registeredBill();
    await api.procurement.recordPayment(bill.id, { amount: 100000, mode: 'NEFT', reference: 'UTR555' });

    const sup = await supplier('D-02');
    expect(sup.rows[1]).toMatchObject({ debit: 100000, credit: 0, sourceType: 'PV', voucherNo: 'PLX/PV/26-27/0001' });
    expect(sup.closing).toBe(-(GRN + TAX - 100000));
    expect((await statementOf(std('BANK'))).closing).toBe(-100000);
    expect((await statementOf(std('CASH'))).rows).toHaveLength(0);

    const pvs = await api.accounts.vouchers({ type: 'PV' });
    expect(pvs).toHaveLength(1);
    expect(pvs[0]).toMatchObject({ no: 'PLX/PV/26-27/0001', status: 'POSTED', date: '2026-12-23', origin: { type: 'PB', id: bill.id, no: bill.billNo } });
    expect(pvs[0].narration).toContain('UTR555');
    expect(pvs[0].lines).toEqual([
      expect.objectContaining({ accountId: api.accounts.partyAccountId('D-02'), debit: 100000, credit: 0 }),
      expect.objectContaining({ accountId: std('BANK'), debit: 0, credit: 100000 }),
    ]);
  });

  it('TC-MP06-05 a cash payment credits Cash; each part payment is its own Payment voucher', async () => {
    const { id } = await toApproved({ dealerId: 'D-01' });
    const bill = await api.procurement.createBill(id);
    await api.procurement.recordPayment(bill.id, { amount: 20000, mode: 'CASH' });
    await api.procurement.recordPayment(bill.id, { amount: GRN - 20000, mode: 'UPI', reference: 'UPI-9' });

    expect((await statementOf(std('CASH'))).closing).toBe(-20000);
    expect((await statementOf(std('BANK'))).closing).toBe(-(GRN - 20000));
    expect((await supplier('D-01')).closing).toBe(0);
    expect((await api.accounts.vouchers({ type: 'PV' })).map((v) => v.no).sort()).toEqual(['PLX/PV/26-27/0001', 'PLX/PV/26-27/0002']);
  });

  it('TC-MP06-06 each posting set carries its source document; the statement row links to the bill', async () => {
    const bill = await registeredBill();
    await api.procurement.recordPayment(bill.id, { amount: 5000, mode: 'CHEQUE', reference: 'CHQ 0012' });
    const [billRow, payRow] = (await supplier('D-02')).rows;
    expect(billRow).toMatchObject({ sourceType: 'PB', sourceId: bill.id, voucherNo: bill.billNo, href: `/procurement/bills/${bill.id}` });
    const pv = (await api.accounts.vouchers({ type: 'PV' }))[0];
    expect(payRow).toMatchObject({ sourceType: 'PV', sourceId: pv.id, href: `/accounts/vouchers/${pv.id}` });
    expect(billRow.narration).toContain(bill.billNo);
    expect(payRow.narration).toContain(bill.billNo);
  });

  it('TC-MP06-07 a refused payment posts nothing', async () => {
    const bill = await registeredBill();
    await expect(api.procurement.recordPayment(bill.id, { amount: GRN + TAX + 1, mode: 'CASH' })).rejects.toMatchObject({ code: expect.any(String) });
    expect((await statementOf(std('CASH'))).rows).toHaveLength(0);
    expect(await api.accounts.vouchers({ type: 'PV' })).toHaveLength(0);
  });
});
