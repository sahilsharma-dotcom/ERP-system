import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';
import type { ExpenseLineInput } from '../types';

const line = (over: Partial<ExpenseLineInput> = {}): ExpenseLineInput =>
  ({ item: 'Room charges', hsnSac: '996311', unit: 'NOS', nos: 1, billQty: 2, rate: 500, gstRate: 12, rcm: false, input: true, ...over });

async function arrange() {
  asRole('AC');
  const hotel = await api.accounts.create({ name: 'Hotel Boarding & Lodging', head: 'EXPENSES', hsnSac: '996311', gstRate: 12 });
  const party = await api.parties.create({ name: 'Hill View Hotel', type: 'supplier', kind: 'SERVICE', town: 'Rudrapur', gstRegistered: true, gstin: '05ABCDE1234F1Z5',
    billingAddress: { line1: '12 Civil Lines', city: 'Rudrapur', stateCode: '05' } });
  const draft = (over: Record<string, unknown> = {}) => ({
    date: '2026-12-20', billNo: 'HV/101', billDate: '2026-12-18', partyId: party.id, debitAccountId: hotel.id,
    inputType: 'GST_INPUT' as const, lines: [line()], ...over,
  });
  const posted = async (over: Record<string, unknown> = {}) => api.accounts.postExpense((await api.accounts.saveExpense(draft(over))).id);
  return { hotel, party, partyAcc: api.accounts.partyAccountId(party.id), draft, posted };
}

describe('MP-05 Voucher actions screen', () => {
  it('TC-MP05-20 cancelling from the voucher screen asks for a reason, then shows it Cancelled with the reason', async () => {
    const { partyAcc, posted } = await arrange();
    const v = await posted();
    const { user } = renderWithApp(`/accounts/vouchers/${v.id}`, { role: 'AC' });
    expect(await screen.findByRole('heading', { name: 'PLX/DE/26-27/0001' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel voucher/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel voucher/i }));
    expect(await within(dialog).findByText(/give a reason/i)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/reason/i), 'Wrong vendor');
    await user.click(within(dialog).getByRole('button', { name: /cancel voucher/i }));
    expect(await screen.findByTestId('voucher-cancelled')).toHaveTextContent('Reason: Wrong vendor');
    expect(screen.queryByRole('button', { name: /cancel voucher/i })).not.toBeInTheDocument();
    expect((await api.accounts.statement({ accountId: partyAcc })).rows).toHaveLength(2);
  });

  it('TC-MP05-21 an Open voucher shows Delete and no Cancel; deleting returns to the list', async () => {
    const { draft } = await arrange();
    const open = await api.accounts.saveExpense(draft());
    const { user } = renderWithApp(`/accounts/vouchers/${open.id}`, { role: 'AC' });
    await user.click(await screen.findByRole('button', { name: /^delete$/i }));
    expect(screen.queryByRole('button', { name: /cancel voucher/i })).not.toBeInTheDocument();
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByRole('heading', { name: 'Vouchers' })).toBeInTheDocument();
    expect(await api.accounts.vouchers()).toEqual([]);
  });

  it('TC-MP05-22 the Attachment tab records the file name, size and uploader', async () => {
    const { posted } = await arrange();
    const v = await posted();
    const { user } = renderWithApp(`/accounts/vouchers/${v.id}`, { role: 'AC' });
    await user.click(await screen.findByRole('tab', { name: /attachment/i }));
    const file = new File(['x'.repeat(2048)], 'HV-101 bill.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByLabelText('Attach scanned bill'), file);
    const row = (await screen.findByRole('cell', { name: 'HV-101 bill.pdf' })).closest('tr')!;
    expect(row).toHaveTextContent('2 KB');
    expect(row).toHaveTextContent('Accountant');
    expect((await api.accounts.voucher(v.id)).attachments).toMatchObject([{ fileName: 'HV-101 bill.pdf', size: 2048, uploadedBy: 'AC' }]);
  });

  it('TC-MP05-23 the Cr/Dr Note tab raises a Debit note, lists it and shows the net amount after notes', async () => {
    const { partyAcc, posted } = await arrange();
    const v = await posted();
    const { user } = renderWithApp(`/accounts/vouchers/${v.id}`, { role: 'AC' });
    await user.click(await screen.findByRole('tab', { name: 'Cr/Dr Note' }));
    expect(await screen.findByTestId('notes-net')).toHaveTextContent('1,120.00');
    await user.type(screen.getByLabelText(/note amount/i), '2000');
    await user.click(screen.getByRole('button', { name: /raise note/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot exceed/);
    await user.clear(screen.getByLabelText(/note amount/i));
    await user.type(screen.getByLabelText(/note amount/i), '112');
    await user.type(screen.getByLabelText(/note narration/i), 'Short supply');
    await user.click(screen.getByRole('button', { name: /raise note/i }));
    const table = await screen.findByRole('table', { name: 'Notes' });
    expect(within(table).getByRole('link', { name: 'PLX/DBN/26-27/0001' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('notes-net')).toHaveTextContent('1,008.00'));
    expect(screen.getByTestId('notes-total')).toHaveTextContent('112.00');
    expect((await api.accounts.statement({ accountId: partyAcc })).closing).toBe(-1008);
  });

  it('TC-MP05-24 Copy From on a new Direct expense lists the party\'s earlier vouchers and copies lines and accounts, not Bill No or dates', async () => {
    const { hotel, party, posted } = await arrange();
    await posted({ narration: 'Monthly lodging', lines: [line(), line({ item: 'Laundry', rate: 50, billQty: 4, gstRate: 18 })] });
    const { user } = renderWithApp('/accounts/expense/new', { role: 'AC' });
    expect(await screen.findByRole('heading', { name: 'Direct expense' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Bill From' }));
    await user.type(screen.getByRole('combobox', { name: 'Bill From' }), 'Hill');
    await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name: /Hill View Hotel/ }));
    await user.click(screen.getByRole('button', { name: /copy from/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: /PLX\/DE\/26-27\/0001/ }));
    await waitFor(() => expect(screen.getByLabelText('Item/Service line 2')).toHaveValue('Laundry'));
    expect(screen.getByLabelText('Item/Service line 1')).toHaveValue('Room charges');
    expect(screen.getByLabelText(/^Debit A\/c/)).toHaveValue(hotel.id);
    expect(screen.getByLabelText(/^Credit A\/c/)).toHaveValue(api.accounts.partyAccountId(party.id));
    expect(screen.getByLabelText(/^Narration/)).toHaveValue('Monthly lodging');
    expect(screen.getByLabelText(/^Bill No/)).toHaveValue('');

    await user.type(screen.getByLabelText(/^Bill No/), 'HV/102');
    await user.click(screen.getByRole('button', { name: /save as open/i }));
    expect(await screen.findByRole('heading', { name: 'Draft voucher' })).toBeInTheDocument();
    const open = (await api.accounts.vouchers({ status: 'OPEN' }))[0];
    expect(open.expense).toMatchObject({ billNo: 'HV/102', totals: { taxable: 1200 } });
  });
});
