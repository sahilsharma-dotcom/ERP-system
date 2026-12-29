import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

const jv = (date: string, amt: number, dr: string, cr: string, narration?: string) =>
  api.accounts.createJournal({ date, narration, lines: [{ accountId: dr, debit: amt }, { accountId: cr, credit: amt }] });

describe('MP-01 Accounts screens', () => {
  it('TC-MP01-12 the Accountant navigation shows Accounts', async () => {
    const { user } = renderWithApp('/dashboard', { role: 'AC' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('button', { name: /^Accounts/ }));
    expect(await within(nav).findByRole('link', { name: /chart of accounts/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /account statement/i })).toBeInTheDocument();
    expect(within(nav).getByText('Accounts')).toBeInTheDocument();
  });

  it('TC-MP01-13 Account statement shows opening, running and closing balance with voucher links', async () => {
    asRole('AC');
    const bank = api.accounts.std('PLX', 'BANK');
    const cash = api.accounts.std('PLX', 'CASH');
    await jv('2026-12-01', 1000, bank, cash, 'Cash deposited');
    const second = await jv('2026-12-05', 250, cash, bank, 'Petty cash withdrawn');
    await jv('2026-12-10', 400, bank, cash);

    const { user } = renderWithApp(`/accounts/statement/${bank}?from=2026-12-05`, { role: 'AC' });
    expect(await screen.findByTestId('stmt-opening')).toHaveTextContent('1,000.00 Dr');
    expect(screen.getAllByTestId('stmt-balance').map((c) => c.textContent)).toEqual(['750.00 Dr', '1,150.00 Dr']);
    expect(screen.getByTestId('stmt-closing')).toHaveTextContent('1,150.00 Dr');

    await user.click(screen.getByRole('link', { name: second.no! }));
    expect(await screen.findByRole('heading', { name: second.no! })).toBeInTheDocument();
    expect(screen.getByText('Petty cash withdrawn')).toBeInTheDocument();
  });

  it('TC-MP01-14 entering a Journal voucher from the screen posts it to the statement', async () => {
    const { user } = renderWithApp('/accounts/journal/new', { role: 'AC' });
    await screen.findByRole('heading', { name: /journal voucher/i });
    await user.selectOptions(await screen.findByLabelText('Account line 1'), api.accounts.std('PLX', 'BANK'));
    await user.type(screen.getByLabelText('Debit line 1'), '500');
    await user.selectOptions(screen.getByLabelText('Account line 2'), api.accounts.std('PLX', 'CASH'));
    await user.type(screen.getByLabelText('Credit line 2'), '400');
    expect(screen.getByRole('button', { name: /post voucher/i })).toBeDisabled();
    expect(screen.getByTestId('jv-difference')).toHaveTextContent('100.00');
    await user.clear(screen.getByLabelText('Credit line 2'));
    await user.type(screen.getByLabelText('Credit line 2'), '500');
    await user.click(screen.getByRole('button', { name: /post voucher/i }));
    expect(await screen.findByRole('heading', { name: 'PLX/JV/26-27/0001' })).toBeInTheDocument();
    expect((await api.accounts.statement({ accountId: api.accounts.std('PLX', 'BANK') })).closing).toBe(500);
  });

  it('TC-MP01-15 chart of accounts: add, search and deactivate an expense account', async () => {
    const { user } = renderWithApp('/accounts', { role: 'AC' });
    expect(await screen.findByRole('heading', { name: 'Sundry Creditors' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /add account/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/account name/i), 'Freight Inward');
    await user.selectOptions(within(dialog).getByLabelText(/^head/i), 'EXPENSES');
    await user.click(within(dialog).getByRole('button', { name: /save/i }));
    await user.type(screen.getByLabelText('Search accounts'), 'freight');
    const row = await screen.findByTestId('account-row-Freight Inward');
    await user.click(within(row).getByRole('button', { name: /deactivate/i }));
    expect(await within(await screen.findByTestId('account-row-Freight Inward')).findByText('Inactive')).toBeInTheDocument();
  });
});
