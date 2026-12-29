import { screen } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

beforeEach(() => dealersOnly());

describe('MP-06 Automatic postings from purchases (screens)', () => {
  it('TC-MP06-08 the Accountant drills from a supplier statement line to the Purchase bill', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    const bill = await api.procurement.createBill(id, { supplierInvoiceNo: 'SP/778', supplierInvoiceDate: '2026-12-23' });

    const { user } = renderWithApp(`/accounts/statement/${api.accounts.partyAccountId('D-02')}`, { role: 'AC' });
    await user.click(await screen.findByRole('link', { name: bill.billNo }));
    expect(await screen.findByText('Purchase Bill')).toBeInTheDocument();
    expect(screen.getByText('SP/778', { exact: false })).toBeInTheDocument();
  });
});

describe('MP-06 Payment vouchers from bill payments (screens)', () => {
  it('TC-MP06-09 a bill payment is listed as a Payment voucher that links back to its bill', async () => {
    const { id } = await toApproved({ dealerId: 'D-01' });
    const bill = await api.procurement.createBill(id);
    await api.procurement.recordPayment(bill.id, { amount: 1000, mode: 'CASH' });

    const { user } = renderWithApp('/accounts/vouchers', { role: 'AC' });
    await user.click(await screen.findByRole('link', { name: 'PLX/PV/26-27/0001' }));
    expect(await screen.findByRole('heading', { name: 'PLX/PV/26-27/0001' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: bill.billNo }));
    expect(await screen.findByText('Self-Invoice / Purchase Voucher')).toBeInTheDocument();
  });
});
