import { act, screen, within, waitFor } from '@testing-library/react';
import { Link } from 'react-router-dom';
import { renderWithApp } from '@/test/helpers';
import { api } from '@/api';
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

const sidebar = async () => within(await screen.findByTestId('sidebar'));
type Scope = ReturnType<typeof within>;
const header = (s: Scope, name: RegExp) => s.getByRole('button', { name });
const expanded = (s: Scope, name: RegExp) => header(s, name).getAttribute('aria-expanded');

async function switchRole(user: { click: (el: Element) => Promise<void> }, name: RegExp) {
  await user.click(screen.getByTestId('role-switcher'));
  await user.click(await screen.findByRole('menuitemradio', { name }));
}

describe('NA-01 expandable sidebar groups', () => {
  it('TC-NA01-01 each group except Overview is a header button with aria-expanded; Overview links always show', async () => {
    renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    expect(s.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(s.queryByRole('button', { name: /^Overview/ })).not.toBeInTheDocument();
    for (const g of [/^Gate & Weighbridge/, /^Procurement/, /^Accounts/, /^Reports/]) {
      expect(header(s, g)).toHaveAttribute('aria-expanded');
    }
  });

  it('TC-NA01-02 on first visit only the active route group is open; a collapsed group link is not rendered', async () => {
    renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    expect(expanded(s, /^Procurement/)).toBe('true');
    for (const g of [/^Gate & Weighbridge/, /^Accounts/, /^Reports/, /^Masters/]) expect(expanded(s, g)).toBe('false');
    expect(s.getByRole('link', { name: /Scrap receipts/ })).toBeInTheDocument();
    expect(s.queryByRole('link', { name: 'Vouchers' })).not.toBeInTheDocument();
  });

  it('TC-NA01-03 clicking a header toggles only that group; Enter and Space work', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    await user.click(header(s, /^Accounts/));
    expect(expanded(s, /^Accounts/)).toBe('true');
    expect(s.getByRole('link', { name: 'Vouchers' })).toBeInTheDocument();
    expect(expanded(s, /^Procurement/)).toBe('true');
    expect(expanded(s, /^Reports/)).toBe('false');
    await user.click(header(s, /^Procurement/));
    expect(expanded(s, /^Procurement/)).toBe('false');
    expect(expanded(s, /^Accounts/)).toBe('true');

    header(s, /^Reports/).focus();
    await user.keyboard('{Enter}');
    expect(expanded(s, /^Reports/)).toBe('true');
    await user.keyboard(' ');
    expect(expanded(s, /^Reports/)).toBe('false');
  });

  describe('navigation from page content', () => {
    const Jump = () => <Link to="/procurement/receipts">Go to receipts</Link>;
    beforeEach(() => {
      registerRoute({ id: 'tc-jump', path: '/tc-jump', element: Jump, roles: 'ALL', title: 'Jump' });
    });
    afterEach(() => __unregisterRoute('tc-jump'));

    it('TC-NA01-04 navigating to a screen in a collapsed group opens that group', async () => {
      const { user } = renderWithApp('/tc-jump', { role: 'PH' });
      const s = await sidebar();
      expect(expanded(s, /^Procurement/)).toBe('false');
      await user.click(screen.getByRole('link', { name: 'Go to receipts' }));
      await waitFor(() => expect(expanded(s, /^Procurement/)).toBe('true'));
      expect(s.getByRole('link', { name: /Scrap receipts/ })).toBeInTheDocument();
    });
  });

  it('TC-NA01-05 open/closed state survives a remount and reload, and is kept per Role', async () => {
    const first = renderWithApp('/dashboard', { role: 'PH' });
    let s = await sidebar();
    await first.user.click(header(s, /^Accounts/));
    expect(expanded(s, /^Accounts/)).toBe('true');

    await switchRole(first.user, /Accountant/);
    await waitFor(() => expect(expanded(s, /^Accounts/)).toBe('false'));
    await switchRole(first.user, /Plant Head/);
    await waitFor(() => expect(expanded(s, /^Accounts/)).toBe('true'));
    first.unmount();

    // Reload: drop the in-memory copy and hydrate from storage.
    await reloadPrefs();
    renderWithApp('/dashboard', { role: 'PH' });
    s = await sidebar();
    expect(expanded(s, /^Accounts/)).toBe('true');
    expect(expanded(s, /^Reports/)).toBe('false');
  });

  it('TC-NA01-06 Fresh start and reloading Demo data do not reset the layout', async () => {
    const first = renderWithApp('/dashboard', { role: 'PH' });
    await first.user.click(header(await sidebar(), /^Reports/));
    first.unmount();
    act(() => api.session.startFresh());
    act(() => api.session.resetDemo());
    await reloadPrefs();
    renderWithApp('/dashboard', { role: 'PH' });
    expect(expanded(await sidebar(), /^Reports/)).toBe('true');
  });

  describe('badge totals', () => {
    const P = () => <div>Badge screen</div>;
    const ids = ['tc-b1', 'tc-b2', 'tc-b0'];
    beforeEach(() => {
      ids.forEach((id) => registerRoute({ id, path: `/${id}`, element: P, roles: ['PH'], title: id }));
      registerNav({ id: 'tc-b1', path: '/tc-b1', label: 'Badge one', group: 'reports', badge: () => 2 });
      registerNav({ id: 'tc-b2', path: '/tc-b2', label: 'Badge two', group: 'reports', badge: async () => 3 });
      registerNav({ id: 'tc-b0', path: '/tc-b0', label: 'Badge zero', group: 'masters', badge: () => 0 });
    });
    afterEach(() => ids.forEach((id) => { __unregisterRoute(id); __unregisterNav(id); }));

    it('TC-NA01-07 a collapsed group shows the sum of its badges; no count when 0', async () => {
      const { user } = renderWithApp('/dashboard', { role: 'PH' });
      const s = await sidebar();
      await waitFor(() => expect(within(header(s, /^Reports/)).getByText('5')).toBeInTheDocument());
      expect(header(s, /^Masters/).textContent).not.toMatch(/\d+$/);
      await user.click(header(s, /^Reports/));
      expect(within(header(s, /^Reports/)).queryByText('5')).not.toBeInTheDocument();
      expect(await s.findByText('2')).toBeInTheDocument();
    });
  });

  it('TC-NA01-08 Expand all opens every visible group; Collapse all closes all but the active group', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    const headers = () => s.getAllByRole('button', { expanded: true }).concat(s.queryAllByRole('button', { expanded: false }));
    await user.click(s.getByRole('button', { name: 'Expand all' }));
    expect(s.queryAllByRole('button', { expanded: false })).toHaveLength(0);
    expect(headers().length).toBeGreaterThan(5);
    await user.click(s.getByRole('button', { name: 'Collapse all' }));
    expect(s.getAllByRole('button', { expanded: true }).map((b) => b.textContent)).toEqual([expect.stringMatching(/^Procurement/)]);
  });

  it('TC-NA01-09 groups with no entries visible to the Role are not rendered', async () => {
    renderWithApp('/gate', { role: 'GS' });
    const s = await sidebar();
    expect(header(s, /^Gate & Weighbridge/)).toBeInTheDocument();
    expect(s.queryByRole('button', { name: /^Accounts/ })).not.toBeInTheDocument();
  });

  it('TC-NA01-11 headers announce the link count; the animation is motion-safe only', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const s = await sidebar();
    const proc = header(s, /^Procurement/);
    const links = within(document.getElementById(proc.getAttribute('aria-controls')!)!).getAllByRole('link');
    expect(proc).toHaveAccessibleName(new RegExp(`${links.length} links`));
    await user.click(header(s, /^Reports/));
    const list = document.getElementById(header(s, /^Reports/).getAttribute('aria-controls')!)!;
    expect(list.className).toMatch(/motion-safe:animate-/);
    expect(list.className).not.toMatch(/(^|\s)animate-/);
  });
});

describe('NA-01 mobile "More" sheet', () => {
  let spy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    spy = vi.spyOn(window, 'matchMedia').mockImplementation((q: string) =>
      ({ matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);
  });
  afterEach(() => spy.mockRestore());

  it('TC-NA01-10 the More sheet uses expandable groups with the active group open; the bottom bar keeps four quick links', async () => {
    const { user } = renderWithApp('/procurement/receipts', { role: 'PH' });
    const bar = within(await screen.findByTestId('bottom-nav'));
    expect(bar.getAllByRole('link')).toHaveLength(4);
    await user.click(bar.getByRole('button', { name: /More/ }));
    const sheet = within(await screen.findByTestId('more-sheet'));
    expect(sheet.getByRole('button', { name: /^Procurement/ })).toHaveAttribute('aria-expanded', 'true');
    expect(sheet.getByRole('button', { name: /^Accounts/ })).toHaveAttribute('aria-expanded', 'false');
    expect(sheet.queryByRole('link', { name: 'Vouchers' })).not.toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: /^Accounts/ }));
    expect(sheet.getByRole('link', { name: 'Vouchers' })).toBeInTheDocument();
  });
});

describe('NA-01 active link', () => {
  it('TC-NA01-12 only the longest-matching link is current: Chart of accounts stays dark on Vouchers', async () => {
    renderWithApp('/accounts/vouchers', { role: 'AC' });
    const s = await sidebar();
    expect(s.getByRole('link', { name: 'Vouchers' })).toHaveAttribute('aria-current', 'page');
    expect(s.getByRole('link', { name: 'Chart of accounts' })).not.toHaveAttribute('aria-current');
  });
});
