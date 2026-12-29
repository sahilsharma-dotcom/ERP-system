import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';

describe('MP-10 Accounts card on the Plant Head dashboard', () => {
  it('TC-MP10-08 partyBalances gives the top 10 creditor and debtor balances, largest first, matching the statements', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const { creditors, debtors } = await api.accounts.partyBalances();
    expect(creditors.length).toBeGreaterThan(0);
    expect(creditors.length).toBeLessThanOrEqual(10);
    expect(debtors.length).toBeGreaterThan(0);
    expect(debtors.length).toBeLessThanOrEqual(10);
    for (const list of [creditors, debtors]) {
      const amounts = list.map((r) => r.balance);
      expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
      for (const a of amounts) expect(a).toBeGreaterThan(0);
    }
    for (const r of creditors) {
      const s = await api.accounts.statement({ accountId: r.accountId });
      expect(s.account.head).toBe('SUNDRY_CREDITORS');
      expect(-s.closing).toBe(r.balance);
      expect(r.href).toBe(`/accounts/statement/${encodeURIComponent(r.accountId)}`);
    }
    for (const r of debtors) {
      const s = await api.accounts.statement({ accountId: r.accountId });
      expect(s.account.head).toBe('SUNDRY_DEBTORS');
      expect(s.closing).toBe(r.balance);
    }
    // A party with no activity (or settled) is not listed; a limit can be passed.
    expect((await api.accounts.partyBalances({ limit: 3 })).creditors).toHaveLength(Math.min(3, creditors.length));
  });

  it('TC-MP10-09 the card lists creditors and debtors with links to their statements', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const { creditors, debtors } = await api.accounts.partyBalances();
    const { user } = renderWithApp('/', { plant: 'PLX', role: 'PH' });
    const card = await screen.findByRole('region', { name: 'Accounts' });
    const cr = await within(card).findByRole('list', { name: 'Top creditors' });
    const dr = within(card).getByRole('list', { name: 'Top debtors' });
    expect(within(cr).getAllByRole('link')).toHaveLength(creditors.length);
    expect(within(dr).getAllByRole('link')).toHaveLength(debtors.length);
    const first = within(cr).getAllByRole('link')[0];
    expect(first).toHaveTextContent(creditors[0].name);
    expect(first).toHaveAttribute('href', creditors[0].href);
    await user.click(within(dr).getAllByRole('link')[0]);
    expect(await screen.findByRole('heading', { name: /Account statement/i })).toBeInTheDocument();
    expect(await screen.findByDisplayValue(`${debtors[0].name} · Sundry Debtors`)).toBeInTheDocument();
  });

  it('TC-MP10-10 only the Plant Head sees the card; it is quiet with no balances', async () => {
    asRole('PH', 'PLX');
    renderWithApp('/', { plant: 'PLX', role: 'PH' });
    const card = await screen.findByRole('region', { name: 'Accounts' });
    expect(await within(card).findByText(/No party balances yet/i)).toBeInTheDocument();
  });

  it('TC-MP10-11 the Shift Supervisor dashboard has no Accounts card', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'SS' });
    renderWithApp('/', { plant: 'PLX', role: 'SS' });
    await screen.findAllByRole('heading');
    expect(screen.queryByRole('region', { name: 'Accounts' })).toBeNull();
  });
});
