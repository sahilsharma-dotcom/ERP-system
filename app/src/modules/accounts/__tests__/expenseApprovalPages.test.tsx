import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import { ApprovalsInboxPage } from '@/modules/approvals/ApprovalsInboxPage';

/** A ₹33,600 hotel bill sent for approval by the Accountant. */
async function pendingHotelBill(over: Record<string, unknown> = {}) {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
  const saved = await api.accounts.saveExpense({
    date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
    lines: [{ item: 'Room charges', billQty: 10, rate: 3000, gstRate: 12, rcm: false, input: true }], expsOfEmp: 'R. Sharma', aprovByEmp: 'K. Verma', ...over,
  });
  const v = await api.accounts.postExpense(saved.id);
  return { hotel, party, v, partyAcc: api.accounts.partyAccountId(party.id) };
}

describe('MP-03 Expense approval screens', () => {
  it('TC-MP03-11 the entry screen records Exps of Emp / Aprov by Emp and shows the voucher Pending approval', async () => {
    asRole('AC');
    const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
    const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
    const open = await api.accounts.saveExpense({
      date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Room charges', billQty: 10, rate: 3000, gstRate: 12, rcm: false, input: true }],
    });
    const { user } = renderWithApp(`/accounts/expense/${open.id}`, { role: 'AC' });
    await waitFor(() => expect(screen.getByLabelText('Item/Service line 1')).toHaveValue('Room charges'));
    await user.type(screen.getByLabelText(/^Exps of Emp/), 'R. Sharma');
    await user.type(screen.getByLabelText(/^Aprov by Emp/), 'K. Verma');
    await user.click(screen.getByRole('button', { name: 'Post voucher' }));

    expect(await screen.findByTestId('expense-approval-status')).toHaveTextContent(/Waiting for Plant Head approval/);
    expect(screen.getByTestId('exps-of-emp')).toHaveTextContent('R. Sharma');
    expect(screen.getByTestId('aprov-by-emp')).toHaveTextContent('K. Verma');
    expect((await api.accounts.voucher(open.id)).status).toBe('PENDING_APPROVAL');
  });

  it('TC-MP03-12 List of Pending Approval on the voucher screen lists the waiting vouchers', async () => {
    await pendingHotelBill();
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await user.click(await screen.findByRole('button', { name: /List of Pending Approval \(1\)/ }));
    const dialog = await screen.findByRole('dialog');
    const table = within(dialog).getByRole('table', { name: 'Pending approval' });
    const row = within(table).getAllByRole('row')[1];
    expect(row).toHaveTextContent('HV/101');
    expect(row).toHaveTextContent('Hill View Hotel');
    expect(row).toHaveTextContent('R. Sharma');
    expect(row).toHaveTextContent('K. Verma');
    expect(row).toHaveTextContent('33,600.00');
  });

  it('TC-MP03-13 the Plant Head sees the expense in the inbox with the employees, modifies the rate and approves', async () => {
    const { v, partyAcc } = await pendingHotelBill();
    const { user } = renderWithApp(<ApprovalsInboxPage />, { role: 'PH' });
    await user.click(await screen.findByRole('tab', { name: /Expenses/ }));
    const detail = await screen.findByTestId('expense-approval-detail');
    expect(within(detail).getByTestId('ap-exps-of-emp')).toHaveTextContent('R. Sharma');
    expect(within(detail).getByTestId('ap-aprov-by-emp')).toHaveTextContent('K. Verma');
    expect(within(detail).getByTestId('ap-expense-net')).toHaveTextContent('33,600');

    const rate = within(detail).getByLabelText('Line 1 rate approved');
    await user.clear(rate);
    await user.type(rate, '2500');
    expect(within(detail).getByTestId('ap-expense-net')).toHaveTextContent('28,000');
    await user.click(within(screen.getByTestId('approval-detail')).getByRole('button', { name: /Approve with changes/ }));

    await waitFor(async () => expect((await api.accounts.voucher(v.id)).status).toBe('POSTED'));
    expect((await api.accounts.statement({ accountId: partyAcc })).closing).toBe(-28000);
  });

  it('TC-MP03-14 the Plant Head changes the threshold in Accounts settings; the Accountant only reads it', async () => {
    const { user, unmount } = renderWithApp('/accounts/settings', { role: 'PH' });
    const input = await screen.findByLabelText(/Approval threshold/);
    await waitFor(() => expect(input).toHaveValue('25000'));
    await user.clear(input);
    await user.type(input, '40000');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await api.accounts.expenseApprovalThreshold()).toBe(40000));
    unmount();

    renderWithApp('/accounts/settings', { role: 'AC' });
    const ro = await screen.findByLabelText(/Approval threshold/);
    await waitFor(() => expect(ro).toHaveValue('40000'));
    expect(ro).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
