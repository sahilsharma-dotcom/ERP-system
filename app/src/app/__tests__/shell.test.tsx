import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { registerRoute, __unregisterRoute } from '../routes.registry';
import { registerNav, __unregisterNav } from '../nav.registry';
import { useAppStore } from '@/store/db';
import { api } from '@/api';

describe('S-00 walking skeleton', () => {
  it('TC-S00-01 logged out: login with logo placeholder and two plant cards', async () => {
    renderWithApp('/', { session: null });
    expect(await screen.findByTestId('brand-logo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pashupati Polytex — Recycling, Kashipur/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pashupati Laminators — Packaging, Kashipur/ })).toBeInTheDocument();
  });

  it('TC-S00-02 picking Polytex lands on the dashboard with the top bar', async () => {
    const { user } = renderWithApp('/login', { session: null });
    await user.click(await screen.findByRole('button', { name: /Pashupati Polytex — Recycling/ }));
    expect(await screen.findByTestId('page-dashboard')).toBeInTheDocument();
    const top = screen.getByTestId('topbar');
    expect(within(top).getByTestId('plant-switcher')).toHaveTextContent('Pashupati Polytex');
    expect(within(top).getByTestId('role-switcher')).toBeInTheDocument();
    expect(await within(top).findByTestId('approvals-bell')).toHaveAttribute('data-count', '0');
    await user.click(within(top).getByTestId('user-menu'));
    expect(await screen.findByRole('menuitem', { name: /Reset demo data/ })).toBeInTheDocument();
  });

  it('TC-S00-03 a deep link without a session redirects to login', async () => {
    renderWithApp('/dashboard', { session: null });
    expect(await screen.findByTestId('page-login')).toBeInTheDocument();
  });

  it('TC-S00-04 the role switcher lists exactly the 9 roles', async () => {
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('role-switcher'));
    const items = await screen.findAllByRole('menuitemradio');
    expect(items.map((i) => i.textContent?.replace(/\s+/g, ' ').trim().split(' · ')[0])).toEqual([
      'Plant Head', 'Gate Security', 'Weighbridge Operator', 'Purchase Officer', 'Shift Supervisor', 'QC Inspector', 'Store Keeper', 'Sales / Dispatch', 'Accountant',
    ]);
  });

  describe('role-filtered routes', () => {
    const A = () => <div>Screen A</div>;
    const B = () => <div>Screen B</div>;
    beforeEach(() => {
      registerRoute({ id: 'tc-a', path: '/a', element: A, roles: ['PH'], title: 'A' });
      registerRoute({ id: 'tc-b', path: '/b', element: B, roles: ['GS'], title: 'B' });
      registerNav({ id: 'tc-a', path: '/a', label: 'Test A', group: 'overview' });
      registerNav({ id: 'tc-b', path: '/b', label: 'Test B', group: 'overview' });
    });
    afterEach(() => {
      ['tc-a', 'tc-b'].forEach((id) => { __unregisterRoute(id); __unregisterNav(id); });
    });

    it('TC-S00-05 switching role to GS filters the sidebar', async () => {
      const { user } = renderWithApp('/dashboard', { role: 'PH' });
      const side = await screen.findByTestId('sidebar');
      expect(within(side).getByRole('link', { name: 'Test A' })).toBeInTheDocument();
      expect(within(side).queryByRole('link', { name: 'Test B' })).not.toBeInTheDocument();
      await user.click(screen.getByTestId('role-switcher'));
      await user.click(await screen.findByRole('menuitemradio', { name: /Gate Security/ }));
      await waitFor(() => expect(within(side).getByRole('link', { name: 'Test B' })).toBeInTheDocument());
      expect(within(side).queryByRole('link', { name: 'Test A' })).not.toBeInTheDocument();
    });

    it('TC-S00-06 a route outside the role shows "Not available for your role"', async () => {
      renderWithApp('/a', { role: 'GS' });
      expect(await screen.findByText('Not available for your role')).toBeInTheDocument();
      expect(screen.queryByText('Screen A')).not.toBeInTheDocument();
    });
  });

  it('TC-S00-07 switching plant updates the scope without a reload', async () => {
    const reload = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...orig, reload } });
    const { user } = renderWithApp('/dashboard');
    expect(await screen.findByText('Namaste PLX')).toBeInTheDocument();
    await user.click(screen.getByTestId('plant-switcher'));
    await user.click(await screen.findByRole('menuitemradio', { name: /Pashupati Laminators/ }));
    await waitFor(() => expect(screen.getByTestId('plant-switcher')).toHaveTextContent('Pashupati Laminators'));
    expect(useAppStore.getState().session?.plant).toBe('PLM');
    expect(await screen.findByText('Namaste PLM')).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    Object.defineProperty(window, 'location', { configurable: true, value: orig });
  });

  it('TC-S00-08 the dashboard reads hello through api.system.hello', async () => {
    const spy = vi.spyOn(api.system, 'hello');
    renderWithApp('/dashboard');
    expect(await screen.findByText('Namaste PLX')).toBeInTheDocument();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('TC-S00-12 Reset demo data → Cancel resets nothing', async () => {
    const reset = vi.spyOn(api.session, 'resetDemo');
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitem', { name: /Reset demo data/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(reset).not.toHaveBeenCalled();
    expect(useAppStore.getState().session).toEqual({ plant: 'PLX', role: 'PH' });
    reset.mockRestore();
  });

  it('TC-S00-11 (component) Reset → Confirm re-seeds and returns to login', async () => {
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitem', { name: /Reset demo data/ }));
    await user.click(await screen.findByRole('button', { name: 'Reset demo' }));
    expect(await screen.findByTestId('page-login')).toBeInTheDocument();
    expect(useAppStore.getState().session).toBeNull();
    expect(useAppStore.getState().db.meta.fixture).toBe('demo');
  });

  it('an unknown URL shows the not-found page inside the shell', async () => {
    renderWithApp('/nope/nothing');
    expect(await screen.findByText(/Page not found/)).toBeInTheDocument();
  });
});

describe('S-B2 demo guide entry point', () => {
  it('TC-SB2 the user menu has "Start demo guide", which starts the guide', async () => {
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitem', { name: /Start demo guide/ }));
    await waitFor(async () => expect((await api.demo.guide.state())?.active).toBe(true));
  });
});
