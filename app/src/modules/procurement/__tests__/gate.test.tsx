import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import { api } from '@/api';
import { loadFixture } from '@/test/helpers';
import { getDb } from '@/store/db';
import { canAccess, matchRoute } from '@/app/routes.registry';
import { GateInwardHome } from '../pages/GateInwardHome';
import { TruckInPage } from '../pages/TruckInPage';
import { clock } from '../components/useNow';
import { dealersOnly } from './flow';
import { renderRoutes } from './render';

const ROUTES = { '/gate/inward': GateInwardHome, '/gate/truck-in': TruckInPage };

describe('S-10 gate home and Truck IN form', () => {
  it('TC-S10-05 gate home: + Truck IN button and 3 vehicles inside', async () => {
    loadFixture('procurement');
    renderRoutes('/gate/inward', ROUTES, { role: 'GS' });
    expect(screen.getByRole('button', { name: '+ Truck IN' })).toBeVisible();
    const list = await screen.findByRole('list', { name: 'Inside plant' });
    expect(within(list).getAllByTestId('inside-truck')).toHaveLength(3);
  });

  it('TC-S10-06 the vehicle no. is upper-cased as typed', async () => {
    dealersOnly();
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    const input = screen.getByLabelText(/vehicle no/i);
    await user.type(input, 'uk06ab1234');
    expect(input).toHaveValue('UK06AB1234');
  });

  it('TC-S10-07 empty vehicle and dealer show errors and nothing is created', async () => {
    dealersOnly();
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    await user.click(screen.getByRole('button', { name: 'Save & mark IN' }));
    expect(await screen.findByText('Enter the vehicle no.')).toBeInTheDocument();
    expect(screen.getByText('Select the dealer')).toBeInTheDocument();
    expect(Object.keys(getDb().scrapReceipts)).toHaveLength(0);
    expect(Object.keys(getDb().gatePasses)).toHaveLength(0);
  });

  it('TC-S10-08 typing "Gup" suggests Gupta Traders, Rudrapur', async () => {
    dealersOnly();
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    await user.type(screen.getByRole('combobox', { name: 'Dealer' }), 'Gup');
    expect(await screen.findByRole('option', { name: /Gupta Traders, Rudrapur/ })).toBeInTheDocument();
  });

  it('TC-S10-09 quick-add a dealer: created via parties, auto-selected, in the dealer master', async () => {
    dealersOnly();
    const spy = vi.spyOn(api.parties, 'create');
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    await user.type(screen.getByRole('combobox', { name: 'Dealer' }), 'New Kabadi');
    await user.click(await screen.findByRole('button', { name: /add new dealer/i }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByLabelText(/dealer name/i)).toHaveValue('New Kabadi');
    await user.type(within(dlg).getByLabelText(/mobile/i), '9876500000');
    await user.selectOptions(within(dlg).getByLabelText(/town/i), 'Bareilly');
    await user.click(within(dlg).getByRole('button', { name: 'Save dealer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Dealer' })).toHaveValue('New Kabadi, Bareilly'));
    const dealers = await api.procurement.dealers();
    expect(dealers.find((d) => d.name === 'New Kabadi')).toMatchObject({ town: 'Bareilly', gstRegistered: false });
    spy.mockRestore();
  });

  it('TC-S10-10 attaching a photo shows a thumbnail and stores photoRef', async () => {
    dealersOnly();
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    await user.type(screen.getByLabelText(/vehicle no/i), 'UK06AB1234');
    await user.type(screen.getByRole('combobox', { name: 'Dealer' }), 'Gupta');
    await user.click(await screen.findByRole('option', { name: /Gupta Traders/ }));
    await user.upload(screen.getByLabelText('Truck photo'), new File(['x'], 'plate.jpg', { type: 'image/jpeg' }));
    expect(screen.getByTestId('photo-thumb')).toHaveTextContent('plate.jpg');
    await user.click(screen.getByRole('button', { name: 'Save & mark IN' }));
    await waitFor(() => expect(Object.values(getDb().scrapReceipts)).toHaveLength(1));
    expect(Object.values(getDb().scrapReceipts)[0].photoRef).toMatch(/plate\.jpg$/);
  });

  it('TC-S10-12 after save: back on gate home, truck on top with a live elapsed time', async () => {
    loadFixture('procurement');
    clock.tickMs = 30;
    try {
      const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
      await user.type(screen.getByLabelText(/vehicle no/i), 'uk06ab1234');
      await user.type(screen.getByRole('combobox', { name: 'Dealer' }), 'Gup');
      await user.click(await screen.findByRole('option', { name: /Gupta Traders/ }));
      await user.type(screen.getByLabelText(/driver name/i), 'Ramesh Kumar');
      await user.type(screen.getByLabelText(/driver mobile/i), '9876543210');
      await user.click(screen.getByRole('button', { name: 'Save & mark IN' }));
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/gate/inward'));
      const list = await screen.findByRole('list', { name: 'Inside plant' });
      const first = within(list).getAllByTestId('inside-truck')[0];
      expect(first).toHaveTextContent('UK06AB1234');
      expect(within(first).getByTestId('elapsed')).toHaveTextContent('0 min');
      vi.setSystemTime(new Date(Date.now() + 65 * 60000));
      await waitFor(() => expect(within(within(screen.getByRole('list', { name: 'Inside plant' })).getAllByTestId('inside-truck')[0]).getByTestId('elapsed')).toHaveTextContent('1 h 5 min'));
    } finally {
      clock.tickMs = 20000;
    }
  });

  it('a vehicle already inside shows an inline error', async () => {
    loadFixture('procurement');
    const { user } = renderRoutes('/gate/truck-in', ROUTES, { role: 'GS' });
    fireEvent.change(screen.getByLabelText(/vehicle no/i), { target: { value: 'UK06CA4521' } });
    await user.type(screen.getByRole('combobox', { name: 'Dealer' }), 'Gup');
    await user.click(await screen.findByRole('option', { name: /Gupta Traders/ }));
    await user.click(screen.getByRole('button', { name: 'Save & mark IN' }));
    expect(await screen.findByText(/already inside the plant/)).toBeInTheDocument();
  });

  it('TC-S10-15 the gate IN route is for GS and PH, not SD', () => {
    for (const path of ['/gate/truck-in', '/gate/inward']) {
      const r = matchRoute(path)!;
      expect(r).toBeDefined();
      expect(canAccess(r, { plant: 'PLX', role: 'SD' })).toBe(false);
      expect(canAccess(r, { plant: 'PLX', role: 'PH' })).toBe(true);
      expect(canAccess(r, { plant: 'PLX', role: 'GS' })).toBe(true);
    }
  });
});
