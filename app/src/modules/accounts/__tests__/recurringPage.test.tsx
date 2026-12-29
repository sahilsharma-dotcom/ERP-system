import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

async function postedRent() {
  asRole('AC');
  const rent = await api.accounts.create({ name: 'Rent', head: 'EXPENSES', hsnSac: '997212', gstRate: 18 });
  const landlord = await api.parties.create({ name: 'Civil Lines Estates', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur',
    gstRegistered: true, gstin: '05ABCDE1234F1Z5', billingAddress: { line1: '4 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const v = await api.accounts.saveExpense({ date: '2026-12-05', billNo: 'R/12', billDate: '2026-12-05', partyId: landlord.id, debitAccountId: rent.id,
    inputType: 'GST_INPUT', narration: 'Office rent',
    lines: [{ item: 'Office rent', billQty: 1, rate: 40000, gstRate: 18, rcm: false, input: true }] });
  return api.accounts.postExpense(v.id);
}

describe('MP-18 Recurring vouchers screens', () => {
  it('TC-MP18-11 "Make recurring" on a Direct expense sets it up; the list shows it and can pause it', async () => {
    const v = await postedRent();
    const { user } = renderWithApp(`/accounts/vouchers/${v.id}`, { role: 'AC' });
    await user.click(await screen.findByRole('button', { name: /make recurring/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Office rent');
    expect(within(dialog).getByLabelText(/^Day of month/)).toHaveValue(5);
    await user.selectOptions(within(dialog).getByLabelText(/^Frequency/), 'QUARTERLY');
    await user.click(within(dialog).getByRole('button', { name: 'Set up' }));
    await waitFor(async () => expect(await api.accounts.recurringVouchers()).toEqual([expect.objectContaining({ name: 'Office rent', frequency: 'QUARTERLY', day: 5 })]));

    const [def] = await api.accounts.recurringVouchers();
    renderWithApp('/accounts/recurring', { role: 'AC' });
    const row = await screen.findByTestId(`recurring-${def.id}`);
    expect(within(row).getByText('Quarterly, day 5')).toBeInTheDocument();
    expect(within(row).getByText('05-Jan-2027')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Pause' }));
    expect(await within(row).findByText('Paused')).toBeInTheDocument();
  });

  it('TC-MP18-12 a drafted voucher opens for editing with its recurring origin and an empty Bill No', async () => {
    const v = await postedRent();
    await api.accounts.createRecurring({ fromVoucherId: v.id, name: 'Office rent', frequency: 'MONTHLY', day: 5 });
    await api.automations.run(new Date('2027-01-05T09:00:00+05:30'));
    const [draft] = await api.accounts.vouchers({ status: 'OPEN' });
    renderWithApp(`/accounts/expense/${draft.id}`, { role: 'AC' });
    expect(await screen.findByTestId('recurring-origin')).toHaveTextContent('Drafted from recurring voucher Office rent for Jan 2027');
    await waitFor(() => expect(screen.getByLabelText('Item/Service line 1')).toHaveValue('Office rent'));
    expect(screen.getByLabelText(/^Bill No/)).toHaveValue('');
  });
});
