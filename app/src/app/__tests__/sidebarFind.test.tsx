import { screen, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';

const sidebar = async () => within(await screen.findByTestId('sidebar'));
type Scope = ReturnType<typeof within>;
const linkNames = (el: HTMLElement) => within(el).getAllByRole('link').map((a) => a.textContent?.trim());

describe('NA-02 sidebar sub-sections', () => {
  it('TC-NA02-01 an open Accounts group shows the Entry, Books, GST and Setup headings with the right links under each', async () => {
    renderWithApp('/accounts/vouchers', { role: 'AC' });
    const s = await sidebar();
    const accounts = s.getByRole('group', { name: 'Accounts' });
    const sections = within(accounts).getAllByRole('group').map((g) => g.getAttribute('aria-label'));
    expect(sections).toEqual(['Entry', 'Books', 'GST', 'Setup']);
    const sec = (name: string) => within(accounts).getByRole('group', { name });
    expect(linkNames(sec('Entry'))).toEqual(['Direct expense', 'Vouchers', 'Payment run', 'Receipt voucher', 'Recurring vouchers']);
    expect(linkNames(sec('Books'))).toEqual(['Chart of accounts', 'Account statement', 'Cost centres', 'Day Book', 'Cost-centre summary']);
    expect(linkNames(sec('GST'))).toEqual(['GST input register', 'RCM register', 'GST checklist']);
    expect(linkNames(sec('Setup'))).toEqual(['Accounts settings']);
    // Quiet headings, not folding levels: no extra buttons inside the group.
    expect(within(accounts).queryAllByRole('button')).toHaveLength(0);
    expect(within(accounts).getByText('Entry')).toBeVisible();
  });

  it('TC-NA02-02 entries without a sub-section render as before (other groups are flat)', async () => {
    renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    const proc = s.getByRole('group', { name: 'Procurement' });
    expect(within(proc).queryAllByRole('group')).toHaveLength(0);
    expect(within(proc).getByRole('link', { name: /Scrap receipts/ })).toBeInTheDocument();
  });
});

const findBox = (s: Scope) => s.getByRole('searchbox', { name: 'Find a screen' });
const expanded = (s: Scope, name: RegExp) => s.getByRole('button', { name }).getAttribute('aria-expanded');

describe('NA-02 Find a screen', () => {
  it('TC-NA02-03 typing shows only matching links, in their groups, and opens those groups', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    expect(expanded(s, /^Accounts/)).toBe('false');
    await user.type(findBox(s), 'register');
    expect(expanded(s, /^Accounts/)).toBe('true');
    const accounts = s.getByRole('group', { name: 'Accounts' });
    expect(linkNames(accounts)).toEqual(['GST input register', 'RCM register']);
    expect(within(accounts).getByRole('group', { name: 'GST' })).toBeInTheDocument();
    expect(s.queryByRole('link', { name: 'Vouchers' })).not.toBeInTheDocument();
    expect(s.queryByRole('link', { name: /Scrap receipts/ })).not.toBeInTheDocument();
  });

  it('TC-NA02-04 groups without matches are hidden; "No screens match" when there are none', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    await user.type(findBox(s), 'day book');
    expect(s.getByRole('link', { name: 'Day Book' })).toBeInTheDocument();
    expect(s.queryByRole('button', { name: /^Procurement/ })).not.toBeInTheDocument();
    expect(s.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(s.queryByText('No screens match')).not.toBeInTheDocument();
    await user.type(findBox(s), 'zzzz');
    expect(s.getByText('No screens match')).toBeInTheDocument();
    expect(s.queryAllByRole('link')).toHaveLength(0);
  });

  it('TC-NA02-05 Escape or clearing the box restores the remembered state, which searching never changes', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    await user.click(s.getByRole('button', { name: /^Reports/ }));
    await user.type(findBox(s), 'voucher');
    expect(expanded(s, /^Accounts/)).toBe('true');
    await user.keyboard('{Escape}');
    expect(findBox(s)).toHaveValue('');
    expect(expanded(s, /^Accounts/)).toBe('false');
    expect(expanded(s, /^Reports/)).toBe('true');
    expect(expanded(s, /^Procurement/)).toBe('true');
    expect(s.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();

    await user.type(findBox(s), 'statement');
    expect(expanded(s, /^Accounts/)).toBe('true');
    await user.clear(findBox(s));
    expect(expanded(s, /^Accounts/)).toBe('false');
    expect(expanded(s, /^Reports/)).toBe('true');
  });

  it('TC-NA02-06 Enter navigates to the first match', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    await user.type(findBox(s), 'day book{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: /Day Book/i })).toBeInTheDocument();
    expect(findBox(s)).toHaveValue('');
    expect(s.getByRole('link', { name: 'Day Book' })).toHaveAttribute('aria-current', 'page');
  });

  it('TC-NA02-07 only links the current Role can open are searched', async () => {
    const { user } = renderWithApp('/gate', { role: 'GS' });
    const s = await sidebar();
    await user.type(findBox(s), 'voucher');
    expect(s.getByText('No screens match')).toBeInTheDocument();
    await user.clear(findBox(s));
    await user.type(findBox(s), 'truck');
    expect(s.getByRole('link', { name: /Scrap truck IN/ })).toBeInTheDocument();
  });
});
