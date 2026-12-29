import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import { dealersOnly, toApproved } from '@/modules/procurement/__tests__/flow';

beforeEach(() => dealersOnly());

let n = 0;
async function bill(date: string, amount?: number) {
  asRole('PH');
  n += 1;
  const { id } = await toApproved({ dealerId: 'D-02', vehicle: `UK06AC${1000 + n}` });
  return api.procurement.createBill(id, { supplierInvoiceNo: `SP/${n}`, supplierInvoiceDate: date, date, amount });
}

describe('MP-17 Payment run and hold (screens)', () => {
  it('TC-MP17-13 the Accountant ticks due bills (held ones can\'t be ticked) and drafts, then posts, the run', async () => {
    const a = await bill('2026-12-10');
    const held = await bill('2026-12-11', 340000);
    asRole('AC');
    const dealer = (await api.parties.get('D-02'))!;

    const { user } = renderWithApp('/accounts/payment-run', { role: 'AC' });
    const due = await screen.findByLabelText('Due by');
    await user.clear(due);
    await user.type(due, '2026-12-21');
    const group = await screen.findByTestId('run-party-D-02');
    expect(within(group).getByText(dealer.name)).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: `Pay ${held.billNo}` })).toBeDisabled();
    expect(within(group).getByText('On payment hold')).toBeInTheDocument();

    await user.click(within(group).getByRole('checkbox', { name: `Pay ${a.billNo}` }));
    expect(screen.getByTestId('run-total')).toHaveTextContent('3,51,618.75');
    await user.click(screen.getByRole('button', { name: 'Draft payment vouchers' }));

    const result = await screen.findByTestId('run-result');
    expect(within(result).getByText('PLX/PYR/26-27/0001')).toBeInTheDocument();
    await user.click(within(result).getByRole('button', { name: 'Post run' }));
    await waitFor(async () => expect((await api.procurement.bill(a.id)).bill.paymentStatus).toBe('PAID'));
    expect((await api.procurement.bill(held.id)).bill.paymentStatus).toBe('PENDING');
  });

  it('TC-MP17-14 the Plant Head sees the payment hold with PO rate, GRN quantity and billed amount', async () => {
    const b = await bill('2026-12-10', 340000);
    const { user } = renderWithApp('/approvals', { role: 'PH' });
    await user.click(await screen.findByRole('tab', { name: /Payment holds/ }));
    const d = await screen.findByTestId('payment-hold-detail');
    expect(d).toHaveTextContent(b.billNo);
    expect(within(d).getByText('PO rate')).toBeInTheDocument();
    expect(within(d).getByText('7,675')).toBeInTheDocument();
    expect(within(d).getByText('₹3,40,000.00')).toBeInTheDocument();
    expect(within(d).getByText(/\+1\.53%/)).toBeInTheDocument();
  });
});
