import { screen, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { useAppStore } from '@/store/db';
import { loadFixture, loadFreshStart } from '@/data/fixtures';

const fixture = () => useAppStore.getState().db.meta.fixture;

describe('Data mode: demo data vs fresh start', () => {
  it('user menu → Fresh start → confirm clears to masters only and returns to login', async () => {
    loadFixture('demo');
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitemradio', { name: /Fresh start/ }));
    await user.click(await screen.findByRole('button', { name: 'Start fresh' }));
    expect(await screen.findByTestId('page-login')).toBeInTheDocument();
    expect(fixture()).toBe('fresh');
    expect(Object.keys(useAppStore.getState().db.shiftLogs)).toHaveLength(0);
  });

  it('Cancel on the confirm keeps the demo data', async () => {
    loadFixture('demo');
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitemradio', { name: /Fresh start/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(fixture()).toBe('demo');
  });

  it('in fresh mode the top bar shows a badge, reset clears entries, and the demo guide is hidden', async () => {
    loadFreshStart();
    const { user } = renderWithApp('/dashboard');
    expect(within(await screen.findByTestId('topbar')).getByTestId('data-mode-badge')).toHaveTextContent('Fresh start');
    expect(screen.queryByTestId('demo-guide-launcher')).toBeNull();
    await user.click(screen.getByTestId('user-menu'));
    expect(await screen.findByRole('menuitem', { name: /Clear all entries/ })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Start demo guide/ })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: /Clear all entries/ }));
    await user.click(await screen.findByRole('button', { name: 'Clear entries' }));
    expect(await screen.findByTestId('page-login')).toBeInTheDocument();
    expect(fixture()).toBe('fresh');
  });

  it('in fresh mode, choosing Demo data in the menu re-loads the demo plant', async () => {
    loadFreshStart();
    const { user } = renderWithApp('/dashboard');
    await user.click(await screen.findByTestId('user-menu'));
    await user.click(await screen.findByRole('menuitemradio', { name: /Demo data/ }));
    await user.click(await screen.findByRole('button', { name: 'Load demo data' }));
    expect(await screen.findByTestId('page-login')).toBeInTheDocument();
    expect(fixture()).toBe('demo');
  });

  it('demo mode shows no badge', async () => {
    loadFixture('demo');
    renderWithApp('/dashboard');
    await screen.findByTestId('topbar');
    expect(screen.queryByTestId('data-mode-badge')).toBeNull();
    expect(await screen.findByTestId('demo-guide-launcher')).toBeInTheDocument();
  });

  it('login page: choose Fresh start, then a plant → signs in on fresh data', async () => {
    loadFixture('demo');
    const { user } = renderWithApp('/login', { session: null });
    const group = await screen.findByRole('radiogroup', { name: /Data/ });
    await user.click(within(group).getByRole('radio', { name: /Fresh start/ }));
    await user.click(screen.getByRole('button', { name: /Pashupati Polytex — Recycling/ }));
    expect(await screen.findByTestId('page-dashboard')).toBeInTheDocument();
    expect(fixture()).toBe('fresh');
    expect(useAppStore.getState().session).toEqual({ plant: 'PLX', role: 'PH' });
  });

  it('login page: leaving the current mode selected keeps the saved data', async () => {
    loadFixture('demo');
    const before = Object.keys(useAppStore.getState().db.shiftLogs).length;
    const { user } = renderWithApp('/login', { session: null });
    const group = await screen.findByRole('radiogroup', { name: /Data/ });
    expect(within(group).getByRole('radio', { name: /Demo data/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: /Pashupati Polytex — Recycling/ }));
    expect(await screen.findByTestId('page-dashboard')).toBeInTheDocument();
    expect(Object.keys(useAppStore.getState().db.shiftLogs)).toHaveLength(before);
  });
});
