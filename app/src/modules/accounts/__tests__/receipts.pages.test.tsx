import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';

beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

async function invoiced(qty = 1000) {
  const so = await confirmedSO(qty, 'C-01');
  const d = await dispatchFifo(so.id, qty);
  return api.sales.createInvoice(d.id);
}

describe('MP-07 Receipt voucher screen', () => {
  it('TC-MP07-15 the Accountant records a bank receipt against an open invoice from the screen', async () => {
    const inv = await invoiced(1000); // ₹1,15,640
    const { user } = renderWithApp('/accounts/receipts/new', { role: 'AC' });
    await screen.findByRole('heading', { name: /receipt voucher/i });

    await user.selectOptions(await screen.findByLabelText('Received from'), 'C-01');
    const row = await screen.findByRole('row', { name: new RegExp(inv.invoiceNo) });
    expect(within(row).getByTestId('rv-outstanding')).toHaveTextContent('1,15,640.00');

    await user.selectOptions(screen.getByLabelText('Mode'), 'NEFT');
    await user.type(screen.getByLabelText('UTR / cheque no.'), 'UTR901');
    await user.type(screen.getByLabelText('Amount'), '100000');
    await user.type(within(row).getByLabelText(`Adjust ${inv.invoiceNo}`), '80000');
    expect(screen.getByTestId('rv-on-account')).toHaveTextContent('20,000.00');
    await user.click(screen.getByRole('button', { name: /post receipt/i }));

    expect(await screen.findByRole('heading', { name: 'PLX/RV/26-27/0001' }, { timeout: 5000 })).toBeInTheDocument();
    const adj = screen.getByTestId('receipt-adjustments');
    expect(within(adj).getByRole('link', { name: inv.invoiceNo })).toBeInTheDocument();
    expect(adj).toHaveTextContent('80,000.00');
    expect(adj).toHaveTextContent('20,000.00');
    asRole('AC');
    expect(await api.accounts.invoiceBalance(inv.id)).toMatchObject({ received: 80000, outstanding: 35640 });
  });

  it('TC-MP07-16 an adjustment above the outstanding amount is flagged and blocks posting', async () => {
    const inv = await invoiced(1000);
    const { user } = renderWithApp('/accounts/receipts/new', { role: 'AC' });
    await user.selectOptions(await screen.findByLabelText('Received from'), 'C-01');
    const row = await screen.findByRole('row', { name: new RegExp(inv.invoiceNo) });
    await user.type(screen.getByLabelText('Amount'), '200000');
    await user.type(within(row).getByLabelText(`Adjust ${inv.invoiceNo}`), '115641');
    expect(within(row).getByText(/more than outstanding/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /post receipt/i })).toBeDisabled();
  });
});

describe('MP-07 Invoice screen: received, outstanding and cancel', () => {
  it('TC-MP07-17 an invoice shows its received and outstanding amounts', async () => {
    const inv = await invoiced(1000);
    asRole('AC');
    await api.accounts.createReceipt({ partyId: 'C-01', date: '2026-12-23', mode: 'CASH', amount: 15640, adjustments: [{ invoiceId: inv.id, amount: 15640 }] });

    renderWithApp(`/sales/invoices/${inv.id}`, { role: 'AC' });
    expect(await screen.findByTestId('invoice-received')).toHaveTextContent('15,640.00');
    expect(screen.getByTestId('invoice-outstanding')).toHaveTextContent('1,00,000.00');
    expect(screen.getByRole('link', { name: 'PLX/RV/26-27/0001' })).toBeInTheDocument();
  });

  it('TC-MP07-18 cancelling a Tax invoice from its screen needs a reason and reverses the customer balance', async () => {
    const inv = await invoiced(1000);
    const { user } = renderWithApp(`/sales/invoices/${inv.id}`, { role: 'SD' });
    await user.click(await screen.findByRole('button', { name: /cancel invoice/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/reason/i), 'Wrong rate');
    await user.click(within(dialog).getByRole('button', { name: /cancel invoice/i }));

    await waitFor(async () => expect((await api.sales.invoice(inv.id)).status).toBe('CANCELLED'));
    expect(await screen.findByText(/Wrong rate/)).toBeInTheDocument();
    asRole('AC');
    expect((await api.accounts.statement({ accountId: api.accounts.partyAccountId('C-01') })).closing).toBe(0);
  });
});
