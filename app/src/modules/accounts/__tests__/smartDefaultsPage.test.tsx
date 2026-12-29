import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

async function arrange() {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const freight = await api.accounts.create({ name: 'Freight Inward', head: 'EXPENSES', hsnSac: '996511', gstRate: 5 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5',
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const cc = Object.fromEntries((await api.accounts.costCentres()).map((c) => [c.name, c.id]));
  return { hotel, freight, party, cc };
}

async function pickParty(user: ReturnType<typeof renderWithApp>['user'], name: RegExp) {
  await user.click(screen.getByRole('combobox', { name: 'Bill From' }));
  await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
}

describe('MP-19 Smart defaults and mistake catcher screen', () => {
  it('TC-MP19-09 picking a repeat party fills Debit A/c, HSN/SAC, GST rate and cost split, each marked suggested and changeable', async () => {
    const { hotel, freight, party, cc } = await arrange();
    const prev = await api.accounts.postExpense((await api.accounts.saveExpense({
      date: '2026-12-15', billNo: 'HV/1', billDate: '2026-12-15', partyId: party.id, debitAccountId: freight.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Freight', hsnSac: '996791', billQty: 1, rate: 1000, gstRate: 18, rcm: false, input: true }],
      costAllocation: { mode: 'PCT', lines: [{ costCentreId: cc['Washing Line'], value: 60 }, { costCentreId: cc.Admin, value: 40 }] },
    })).id);

    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await pickParty(user, /Hill View Hotel/);

    await waitFor(() => expect(screen.getByLabelText(/^Debit A\/c/)).toHaveValue(freight.id));
    expect(screen.getByTestId('smart-defaults')).toHaveTextContent(`Suggested from ${prev.no}`);
    expect(screen.getByTestId('suggested-debit')).toHaveTextContent('Suggested');
    expect(screen.getByLabelText('HSN/SAC line 1')).toHaveValue('996791');
    expect(screen.getByLabelText('HSN/SAC line 1')).toHaveAttribute('data-suggested', 'true');
    expect(screen.getByLabelText('GST % line 1')).toHaveValue('18');
    expect(screen.getByLabelText('GST % line 1')).toHaveAttribute('data-suggested', 'true');

    // Changing a suggested field clears its mark.
    await user.clear(screen.getByLabelText('GST % line 1'));
    await user.type(screen.getByLabelText('GST % line 1'), '12');
    expect(screen.getByLabelText('GST % line 1')).not.toHaveAttribute('data-suggested');
    await user.selectOptions(screen.getByLabelText(/^Debit A\/c/), hotel.id);
    expect(screen.queryByTestId('suggested-debit')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /cost allocation/i }));
    expect(await screen.findByTestId('suggested-allocation')).toHaveTextContent('Suggested');
    expect(screen.getByLabelText('Cost centre line 1')).toHaveValue(cc['Washing Line']);
    expect(screen.getByLabelText('Allocation line 1')).toHaveValue('60');
    expect(screen.getByLabelText('Allocation line 2')).toHaveValue('40');
  });

  it('TC-MP19-10 a party with no history gets the expense account\'s defaults, marked suggested', async () => {
    const { hotel } = await arrange();
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await pickParty(user, /Hill View Hotel/);
    expect(await screen.findByTestId('billfrom-gstin')).toHaveTextContent('05ABCDE1234F1Z5');
    expect(screen.queryByTestId('smart-defaults')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Debit A\/c/)).toHaveValue('');
    await user.selectOptions(screen.getByLabelText(/^Debit A\/c/), hotel.id);
    await waitFor(() => expect(screen.getByLabelText('HSN/SAC line 1')).toHaveValue('996311'));
    expect(screen.getByLabelText('HSN/SAC line 1')).toHaveAttribute('data-suggested', 'true');
    expect(screen.getByLabelText('GST % line 1')).toHaveValue('12');
  });

  it('TC-MP19-11 warnings appear inline with their reason as you type and never block saving', async () => {
    const { hotel, party } = await arrange();
    await api.accounts.postExpense((await api.accounts.saveExpense({
      date: '2026-12-15', billNo: 'HV/1', billDate: '2026-12-15', partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Room', billQty: 1, rate: 1000, gstRate: 12, rcm: false, input: true }],
    })).id);
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await user.type(screen.getByLabelText(/^Bill No/), 'HV/2');
    await pickParty(user, /Hill View Hotel/);
    await waitFor(() => expect(screen.getByLabelText(/^Debit A\/c/)).toHaveValue(hotel.id));

    const billDate = screen.getByLabelText(/^Bill Date/);
    await user.clear(billDate);
    await user.type(billDate, '2027-01-10');
    expect(await screen.findByTestId('warn-billDate')).toHaveTextContent(/Bill Date is in the future/);

    await user.type(screen.getByLabelText('Item/Service line 1'), 'Room');
    await user.type(screen.getByLabelText('Bill Qty line 1'), '1');
    await user.type(screen.getByLabelText('Rate line 1'), '1000');
    expect(screen.queryByTestId('warn-net')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Rate line 1'), '0');
    expect(await screen.findByTestId('warn-net')).toHaveTextContent(/10× this party's usual bill of ₹1,120/);

    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByRole('heading', { name: 'Draft voucher' })).toBeInTheDocument();
    const open = (await api.accounts.vouchers({ type: 'DE' })).find((v) => v.status === 'OPEN');
    expect(open?.expense).toMatchObject({ billNo: 'HV/2', billDate: '2027-01-10' });
  });

  it('TC-MP19-12 a GSTIN state that doesn\'t match the address is flagged next to Bill From', async () => {
    asRole('AC');
    await api.parties.create({ name: 'Delhi Movers', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '07ABCDE1234F1Z3',
      billingAddress: { line1: '4 Kashipur Road', city: 'Rudrapur', stateCode: '05' } });
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await pickParty(user, /Delhi Movers/);
    expect(await screen.findByTestId('warn-partyId')).toHaveTextContent(/GSTIN is from Delhi \(07\) but the address is in Uttarakhand \(05\)/);
  });
});
