import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

async function openExpense(over: Record<string, unknown> = {}) {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES' });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5' });
  const cc = Object.fromEntries((await api.accounts.costCentres()).map((c) => [c.name, c.id]));
  const v = await api.accounts.saveExpense({
    date: '2026-12-20', billNo: 'HV/1', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id, inputType: 'GST_INPUT',
    lines: [{ item: 'Room charges', billQty: 1, rate: 1000, gstRate: 12, rcm: false, input: true }], ...over,
  });
  return { v, cc };
}

describe('MP-04 Cost centre screens', () => {
  it('TC-MP04-11 the Accountant adds and deactivates a cost centre', async () => {
    const { user } = renderWithApp('/accounts/cost-centres', { role: 'AC' });
    expect(await screen.findByTestId('cc-row-Washing Line')).toBeInTheDocument();
    await user.type(screen.getByLabelText('New cost centre'), 'Baling');
    await user.click(screen.getByRole('button', { name: /add cost centre/i }));
    const row = await screen.findByTestId('cc-row-Baling');
    await user.click(within(row).getByRole('button', { name: 'Deactivate' }));
    expect(await within(screen.getByTestId('cc-row-Baling')).findByText('Inactive')).toBeInTheDocument();
    expect((await api.accounts.costCentres()).map((c) => c.name)).not.toContain('Baling');
  });

  it('TC-MP04-12 Cost Allocation on a Direct expense refuses a split that does not add up, then saves by %', async () => {
    const { v, cc } = await openExpense();
    const { user } = renderWithApp(`/accounts/expense/${v.id}`, { role: 'AC' });
    await screen.findByRole('heading', { name: 'Direct expense' });
    await user.click(screen.getByRole('tab', { name: /cost allocation/i }));
    expect(await screen.findByTestId('alloc-taxable')).toHaveTextContent('1,000.00');
    await user.click(screen.getByRole('button', { name: /add cost centre/i }));
    await user.click(screen.getByRole('button', { name: /add cost centre/i }));
    await user.selectOptions(screen.getByLabelText('Cost centre line 1'), cc['Washing Line']);
    await user.type(screen.getByLabelText('Allocation line 1'), '600');
    await user.selectOptions(screen.getByLabelText('Cost centre line 2'), cc['Admin']);
    await user.type(screen.getByLabelText('Allocation line 2'), '300');
    expect(screen.getByTestId('alloc-remaining')).toHaveTextContent('100.00');

    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/must add up to the taxable value/i);
    expect((await api.accounts.voucher(v.id)).costAllocation).toBeUndefined();

    await user.click(screen.getByRole('radio', { name: 'By %' }));
    await user.clear(screen.getByLabelText('Allocation line 1'));
    await user.type(screen.getByLabelText('Allocation line 1'), '75');
    await user.clear(screen.getByLabelText('Allocation line 2'));
    await user.type(screen.getByLabelText('Allocation line 2'), '25');
    expect(screen.getByTestId('alloc-share-1')).toHaveTextContent('750.00');
    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByTestId('alloc-view')).toHaveTextContent(/Washing Line\s*750\.00/);
    await waitFor(async () => expect((await api.accounts.voucher(v.id)).costAllocation).toEqual({
      mode: 'PCT', lines: [{ costCentreId: cc['Washing Line'], value: 75, amount: 750 }, { costCentreId: cc['Admin'], value: 25, amount: 250 }],
    }));
  });

  it('TC-MP04-13 the Plant Head sees the cost-centre summary and drills down to the vouchers', async () => {
    const washing = 'PLX-CC-washing-line'; // seeded ids are stable
    const { v } = await openExpense({ date: '2026-12-22', costAllocation: { mode: 'AMOUNT', lines: [{ costCentreId: washing, value: 1000 }] } });
    const posted = await api.accounts.postExpense(v.id);
    const { user } = renderWithApp('/accounts/cost-centres/summary', { role: 'PH' });
    const row = await screen.findByTestId('ccs-row-Washing Line');
    expect(within(row).getByTestId('ccs-total')).toHaveTextContent('1,000.00');
    expect(within(screen.getByTestId('ccs-row-Unallocated')).getByTestId('ccs-total')).toHaveTextContent('0.00');
    expect(screen.getByTestId('ccs-grand-total')).toHaveTextContent('1,000.00');
    await user.click(within(row).getByRole('button', { name: 'Washing Line' }));
    const region = await screen.findByRole('region', { name: 'Washing Line vouchers' });
    await user.click(within(region).getByRole('link', { name: posted.no! }));
    expect(await screen.findByRole('heading', { name: posted.no! })).toBeInTheDocument();
  });
});

