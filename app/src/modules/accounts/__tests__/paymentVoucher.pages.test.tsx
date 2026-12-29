import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

beforeEach(() => dealersOnly());

describe('MP-08 Payment voucher (screens)', () => {
  it('TC-MP08-09 the Accountant pays a dealer against an open bill, leaving the rest on account', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    const bill = await api.procurement.createBill(id, { supplierInvoiceNo: 'SP/778', supplierInvoiceDate: '2026-12-23' });
    asRole('AC');
    const dealer = (await api.parties.get('D-02'))!;

    const { user } = renderWithApp('/accounts/vouchers', { role: 'AC' });
    await user.click(await screen.findByRole('link', { name: /Payment voucher/ }));
    await user.selectOptions(await screen.findByLabelText('Party'), api.accounts.partyAccountId('D-02'));

    const row = (await screen.findByText(bill.billNo)).closest('tr')!;
    expect(within(row).getAllByText('3,51,618.75')).toHaveLength(2); // amount and outstanding
    expect(within(row).getByText('SP/778')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'NEFT' }));
    await user.type(screen.getByLabelText('UTR no'), 'UTR777');
    await user.type(screen.getByLabelText('Amount'), '360000');
    // Over the outstanding: refused on screen, and the save stays disabled.
    await user.type(within(row).getByLabelText(`Adjust ${bill.billNo}`), '400000');
    expect(await screen.findByText(/more than its outstanding/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Post voucher' })).toBeDisabled();
    await user.clear(within(row).getByLabelText(`Adjust ${bill.billNo}`));
    await user.click(within(row).getByRole('button', { name: `Adjust full ${bill.billNo}` }));
    expect(screen.getByTestId('pv-on-account')).toHaveTextContent('8,381.25');

    await user.click(screen.getByRole('button', { name: 'Post voucher' }));
    expect(await screen.findByRole('heading', { name: 'PLX/PV/26-27/0001' })).toBeInTheDocument();
    const adj = screen.getByTestId('pv-adjustments');
    expect(within(adj).getByRole('link', { name: bill.billNo })).toBeInTheDocument();
    expect(within(adj).getByText('8,381.25')).toBeInTheDocument();
    expect(within(adj).getByText(dealer.name)).toBeInTheDocument();

    await waitFor(async () => expect((await api.procurement.bill(bill.id)).bill.paymentStatus).toBe('PAID'));
    expect(await api.accounts.vouchers({ type: 'PV' })).toHaveLength(1);
  });

  it('TC-MP08-10 a party with nothing open shows an empty list; the whole amount goes on account', async () => {
    const { user } = renderWithApp('/accounts/payments/new', { role: 'AC' });
    await user.selectOptions(await screen.findByLabelText('Party'), api.accounts.partyAccountId('D-05'));
    expect(await screen.findByText('No open bills or expense vouchers')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Amount'), '2500');
    expect(screen.getByTestId('pv-on-account')).toHaveTextContent('2,500.00');
    await user.click(screen.getByRole('button', { name: 'Post voucher' }));
    expect(await screen.findByRole('heading', { name: 'PLX/PV/26-27/0001' })).toBeInTheDocument();
    expect((await api.accounts.statement({ accountId: api.accounts.std('PLX', 'CASH') })).closing).toBe(-2500);
  });
});
