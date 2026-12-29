import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

async function arrange() {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5',
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  return { hotel, party };
}

describe('MP-02 Direct expense screen', () => {
  it('TC-MP02-12 entering a Direct expense fills Bill From, pre-fills the line, totals it and posts it', async () => {
    const { hotel, party } = await arrange();
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    expect(await screen.findByRole('heading', { name: 'Direct expense' })).toBeInTheDocument();
    for (const label of ['Bill From', 'Ship From', 'Debit A/c', 'Credit A/c', 'Bill No', 'Bill Date', 'Doc Date']) {
      expect(screen.getAllByText((_, el) => el?.tagName === 'LABEL' && el.textContent?.replace('*', '') === label).length).toBe(1);
    }
    expect(screen.getByLabelText('RCM Y/N line 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Input Y/N line 1')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Bill No/), 'HV/101');
    await user.click(screen.getByRole('combobox', { name: 'Bill From' }));
    await user.type(screen.getByRole('combobox', { name: 'Bill From' }), 'Hill');
    await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name: /Hill View Hotel/ }));
    expect(await screen.findByTestId('billfrom-gstin')).toHaveTextContent('05ABCDE1234F1Z5');
    expect(screen.getByTestId('billfrom-pan')).toHaveTextContent('ABCDE1234F');
    expect(screen.getByTestId('billfrom-state')).toHaveTextContent('Uttarakhand (05)');
    expect(screen.getByTestId('billfrom-address')).toHaveTextContent('12 Civil Lines, Rudrapur');
    expect(screen.getByLabelText(/^Credit A\/c/)).toHaveValue(api.accounts.partyAccountId(party.id));

    await user.selectOptions(screen.getByLabelText(/^Debit A\/c/), hotel.id);
    await waitFor(() => expect(screen.getByLabelText('HSN/SAC line 1')).toHaveValue('996311'));
    expect(screen.getByLabelText('GST % line 1')).toHaveValue('12');

    await user.type(screen.getByLabelText('Item/Service line 1'), 'Room charges');
    await user.type(screen.getByLabelText('Bill Qty line 1'), '10');
    await user.type(screen.getByLabelText('Rate line 1'), '100');
    await user.type(screen.getByLabelText('Disc % line 1'), '10');
    await user.type(screen.getByLabelText('Pack % line 1'), '5');
    expect(screen.getByTestId('amount-line-1')).toHaveTextContent('1,000.00');

    await user.click(screen.getByRole('tab', { name: /item total/i }));
    expect(await screen.findByTestId('total-taxable')).toHaveTextContent('945.00');
    expect(screen.getByTestId('total-cgst')).toHaveTextContent('56.70');
    expect(screen.getByTestId('total-sgst')).toHaveTextContent('56.70');
    expect(screen.getByTestId('total-igst')).toHaveTextContent('0.00');
    expect(screen.getByTestId('total-rcm')).toHaveTextContent('0.00');
    expect(screen.getByTestId('total-net')).toHaveTextContent('1,058.40');

    await user.click(screen.getByRole('button', { name: /post voucher/i }));
    expect(await screen.findByRole('heading', { name: 'PLX/DE/26-27/0001' })).toBeInTheDocument();
    expect((await api.accounts.statement({ accountId: hotel.id })).closing).toBe(945);
    expect((await api.accounts.statement({ accountId: api.accounts.partyAccountId(party.id) })).closing).toBe(-1058.4);
  });

  it('TC-MP02-13 a new service vendor can be added from the voucher; the voucher saves as Open with no postings', async () => {
    const { hotel } = await arrange();
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await user.type(screen.getByLabelText(/^Bill No/), 'KT-9');
    await user.click(screen.getByRole('combobox', { name: 'Bill From' }));
    await user.type(screen.getByRole('combobox', { name: 'Bill From' }), 'Kumaon Transport');
    await user.click(await screen.findByRole('button', { name: /add service vendor/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/vendor name/i)).toHaveValue('Kumaon Transport');
    await user.click(within(dialog).getByRole('button', { name: /save vendor/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const vendor = (await api.parties.list({ q: 'Kumaon' }))[0];
    expect(vendor).toMatchObject({ kind: 'SERVICE', type: 'supplier' });
    await waitFor(() => expect(screen.getByLabelText(/^Credit A\/c/)).toHaveValue(api.accounts.partyAccountId(vendor.id)));

    await user.selectOptions(screen.getByLabelText(/^Debit A\/c/), hotel.id);
    await user.type(screen.getByLabelText('Item/Service line 1'), 'Freight');
    await user.type(screen.getByLabelText('Bill Qty line 1'), '1');
    await user.type(screen.getByLabelText('Rate line 1'), '2500');
    await user.selectOptions(screen.getByLabelText('RCM Y/N line 1'), 'Y');
    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByRole('heading', { name: 'Draft voucher' })).toBeInTheDocument();
    const [open] = await api.accounts.vouchers({ type: 'DE' });
    expect(open).toMatchObject({ status: 'OPEN' });
    expect(open.expense!.totals.rcmLiability).toBe(300);
    expect((await api.accounts.statement({ accountId: hotel.id })).rows).toHaveLength(0);

  });

  it('TC-MP02-14 the screen refuses a Bill No the party has already booked this year', async () => {
    const { hotel, party } = await arrange();
    await api.accounts.saveExpense({ date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
      lines: [{ item: 'Room', billQty: 1, rate: 1000, gstRate: 12, rcm: false, input: true }] });
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await user.type(screen.getByLabelText(/^Bill No/), 'HV/101');
    await user.click(screen.getByRole('combobox', { name: 'Bill From' }));
    await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name: /Hill View Hotel/ }));
    await user.selectOptions(screen.getByLabelText(/^Debit A\/c/), hotel.id);
    await user.type(screen.getByLabelText('Item/Service line 1'), 'Room');
    await user.type(screen.getByLabelText('Bill Qty line 1'), '1');
    await user.type(screen.getByLabelText('Rate line 1'), '1000');
    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already booked/i);
    expect(await api.accounts.vouchers({ type: 'DE' })).toHaveLength(1);
  });
});
