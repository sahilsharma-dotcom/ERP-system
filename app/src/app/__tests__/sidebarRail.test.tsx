import { act, screen, waitFor, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { registerRoute, __unregisterRoute } from '../routes.registry';
import { registerNav, __unregisterNav } from '../nav.registry';
import { UI_PREFS_KEY, useUiPrefsStore } from '@/layouts/uiPrefs';

/** Simulate a page reload: forget the in-memory prefs and hydrate them from localStorage. */
async function reloadPrefs() {
  const saved = localStorage.getItem(UI_PREFS_KEY);
  act(() => useUiPrefsStore.setState({ byRole: {} }));
  if (saved) localStorage.setItem(UI_PREFS_KEY, saved);
  else localStorage.removeItem(UI_PREFS_KEY);
  await act(() => useUiPrefsStore.persist.rehydrate());
}

const sidebarEl = () => screen.findByTestId('sidebar');

describe('NA-03 sidebar icon rail', () => {
  it('TC-NA03-01 a collapse control switches the sidebar to rail mode and back; the main content gains the width', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const aside = await sidebarEl();
    const s = within(aside);
    expect(aside).toHaveAttribute('data-rail', 'false');
    expect(aside.className).toMatch(/w-\[264px\]/);

    await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
    expect(aside).toHaveAttribute('data-rail', 'true');
    expect(aside.className).not.toMatch(/w-\[264px\]/);
    expect(aside.className).toMatch(/w-\[72px\]/);
    // Full-sidebar group headers and links are gone; the rail replaces them.
    expect(s.queryByRole('button', { name: /^Procurement, / })).not.toBeInTheDocument();
    expect(s.queryByRole('link', { name: /Scrap receipts/ })).not.toBeInTheDocument();

    await user.click(s.getByRole('button', { name: 'Expand sidebar' }));
    expect(aside).toHaveAttribute('data-rail', 'false');
    expect(s.getByRole('link', { name: /Scrap receipts/ })).toBeInTheDocument();
  });

  it('TC-NA03-02 rail shows one labelled icon button per visible group, with the active group highlighted', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = within(await sidebarEl());
    await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
    const rail = within(s.getByRole('navigation', { name: 'Main' }));
    const names = rail.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(expect.arrayContaining(['Overview', 'Gate & Weighbridge', 'Procurement', 'Accounts', 'Reports', 'Masters']));
    expect(new Set(names).size).toBe(names.length);
    expect(rail.getByRole('button', { name: 'Procurement' })).toHaveAttribute('aria-current', 'true');
    expect(rail.getByRole('button', { name: 'Accounts' })).not.toHaveAttribute('aria-current');
  });

  it('TC-NA03-02 groups the Role cannot see get no rail icon', async () => {
    const { user } = renderWithApp('/gate', { role: 'GS' });
    const s = within(await sidebarEl());
    await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
    expect(s.getByRole('button', { name: 'Gate & Weighbridge' })).toBeInTheDocument();
    expect(s.queryByRole('button', { name: 'Accounts' })).not.toBeInTheDocument();
  });

  describe('badge totals', () => {
    const P = () => <div>Badge screen</div>;
    const ids = ['tc-r1', 'tc-r2', 'tc-r0'];
    beforeEach(() => {
      ids.forEach((id) => registerRoute({ id, path: `/${id}`, element: P, roles: ['PH'], title: id }));
      registerNav({ id: 'tc-r1', path: '/tc-r1', label: 'Rail one', group: 'reports', badge: () => 2 });
      registerNav({ id: 'tc-r2', path: '/tc-r2', label: 'Rail two', group: 'reports', badge: async () => 3 });
      registerNav({ id: 'tc-r0', path: '/tc-r0', label: 'Rail zero', group: 'masters', badge: () => 0 });
    });
    afterEach(() => ids.forEach((id) => { __unregisterRoute(id); __unregisterNav(id); }));

    it('TC-NA03-03 a group icon shows its badge total when above 0', async () => {
      const { user } = renderWithApp('/dashboard', { role: 'PH' });
      const s = within(await sidebarEl());
      await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
      await waitFor(() => expect(within(s.getByRole('button', { name: 'Reports' })).getByText('5')).toBeInTheDocument());
      expect(s.getByRole('button', { name: 'Masters' }).textContent).toBe('');
    });
  });
  it('TC-NA03-04 hover, keyboard focus or activation opens a flyout with the group links; clicking a link navigates', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = within(await sidebarEl());
    await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
    const accounts = s.getByRole('button', { name: 'Accounts' });
    expect(accounts).toHaveAttribute('aria-expanded', 'false');
    expect(s.queryByRole('link', { name: 'Vouchers' })).not.toBeInTheDocument();

    await user.hover(accounts);
    expect(accounts).toHaveAttribute('aria-expanded', 'true');
    const flyout = within(document.getElementById(accounts.getAttribute('aria-controls')!)!);
    expect(flyout.getByRole('link', { name: 'Vouchers' })).toBeInTheDocument();
    await user.unhover(accounts);
    await waitFor(() => expect(accounts).toHaveAttribute('aria-expanded', 'false'));

    // Keyboard focus opens it; Tab moves into the links.
    const reports = s.getByRole('button', { name: 'Reports' });
    reports.focus();
    await waitFor(() => expect(reports).toHaveAttribute('aria-expanded', 'true'));
    expect(accounts).toHaveAttribute('aria-expanded', 'false');

    // Activation (click) opens it too.
    await user.click(accounts);
    expect(accounts).toHaveAttribute('aria-expanded', 'true');
    await user.click(s.getByRole('link', { name: 'Vouchers' }));
    expect(s.queryByRole('link', { name: 'Vouchers' })).not.toBeInTheDocument();
    await waitFor(() => expect(s.getByRole('button', { name: 'Accounts' })).toHaveAttribute('aria-current', 'true'));
    expect(document.title).toMatch(/^Vouchers/);
  });

  it('TC-NA03-05 Escape closes the flyout and returns focus to the icon', async () => {
    const { user } = renderWithApp('/dashboard', { role: 'PH' });
    const s = within(await sidebarEl());
    await user.click(s.getByRole('button', { name: 'Collapse sidebar' }));
    const accounts = s.getByRole('button', { name: 'Accounts' });
    accounts.focus();
    await waitFor(() => expect(accounts).toHaveAttribute('aria-expanded', 'true'));
    const first = within(document.getElementById(accounts.getAttribute('aria-controls')!)!).getAllByRole('link')[0];
    await user.tab();
    expect(first).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(accounts).toHaveAttribute('aria-expanded', 'false');
    expect(accounts).toHaveFocus();
    expect(first).not.toBeInTheDocument();
    // Enter re-opens it from the keyboard.
    await user.keyboard('{Enter}');
    expect(accounts).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(accounts).toHaveAttribute('aria-expanded', 'false');
  });

  it('TC-NA03-06 rail mode is remembered across remounts and reloads, per Role', async () => {
    const first = renderWithApp('/dashboard', { role: 'PH' });
    await first.user.click(within(await sidebarEl()).getByRole('button', { name: 'Collapse sidebar' }));
    expect(await sidebarEl()).toHaveAttribute('data-rail', 'true');
    first.unmount();

    const other = renderWithApp('/dashboard', { role: 'AC' });
    expect(await sidebarEl()).toHaveAttribute('data-rail', 'false');
    other.unmount();

    await reloadPrefs();
    renderWithApp('/dashboard', { role: 'PH' });
    expect(await sidebarEl()).toHaveAttribute('data-rail', 'true');
  });
});
