import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { WeighbridgePage } from '../pages/WeighbridgePage';
import { WeighSlipPage } from '../pages/WeighSlipPage';
import { dealersOnly, toAtGate, toTare, toUnloaded } from './flow';
import { renderRoutes } from './render';

const ROUTES = { '/gate/weighbridge': WeighbridgePage, '/gate/weigh-slip/:id': WeighSlipPage };
beforeEach(() => dealersOnly());

describe('S-11 weighbridge screen', () => {
  it('TC-S11-01 awaiting gross shows 2, awaiting tare shows 1', async () => {
    await toAtGate();
    await toAtGate({ vehicle: 'UP25T5678' });
    await toUnloaded({ vehicle: 'DL1CAB1234' });
    renderRoutes('/gate/weighbridge', ROUTES, { role: 'WB' });
    const gross = await screen.findByRole('region', { name: 'Awaiting Gross' });
    expect(within(gross).getAllByTestId('queue-row')).toHaveLength(2);
    expect(within(screen.getByRole('region', { name: 'Awaiting Tare' })).getAllByTestId('queue-row')).toHaveLength(1);
  });

  it('TC-S11-10 tare ≥ gross: inline error and save disabled', async () => {
    await toUnloaded();
    const { user } = renderRoutes('/gate/weighbridge', ROUTES, { role: 'WB' });
    const tare = within(await screen.findByRole('region', { name: 'Awaiting Tare' }));
    await user.type(tare.getByLabelText('Tare weight UK06AB1234'), '19000');
    expect(tare.getByRole('alert')).toHaveTextContent(/less than gross/);
    expect(tare.getByRole('button', { name: /record tare/i })).toBeDisabled();
  });

  it('records gross from the screen', async () => {
    const id = await toAtGate();
    const { user } = renderRoutes('/gate/weighbridge', ROUTES, { role: 'WB' });
    const q = within(await screen.findByRole('region', { name: 'Awaiting Gross' }));
    await user.type(q.getByLabelText('Gross weight UK06AB1234'), '18450');
    await user.click(q.getByRole('button', { name: /record gross/i }));
    await waitFor(async () => expect((await api.procurement.receipt(id)).receipt.status).toBe('WEIGHED_GROSS'));
  });

  it('TC-S11-11 the weigh slip shows vehicle, dealer, gross, tare, net and both times', async () => {
    const id = await toTare();
    renderRoutes(`/gate/weigh-slip/${id}`, ROUTES, { role: 'WB' });
    const sheet = await screen.findByTestId('print-sheet');
    for (const t of ['UK06AB1234', 'Gupta Traders, Rudrapur', '18,450 kg', '6,200 kg', '12,250 kg', 'PLX/WBS/26-27/0001']) expect(sheet).toHaveTextContent(t);
    expect(within(sheet).getAllByText('23-Dec-2026 10:00').length).toBeGreaterThanOrEqual(2);
  });

  it('TC-S11-12 capture fills a valid integer that can be overwritten', async () => {
    await toAtGate();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { user } = renderRoutes('/gate/weighbridge', ROUTES, { role: 'WB' });
    const q = within(await screen.findByRole('region', { name: 'Awaiting Gross' }));
    await user.click(q.getByRole('button', { name: 'Capture from weighbridge' }));
    const input = q.getByLabelText('Gross weight UK06AB1234') as HTMLInputElement;
    const v = Number(input.value);
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(1000);
    expect(v).toBeLessThanOrEqual(60000);
    vi.mocked(Math.random).mockRestore();
    await user.clear(input);
    await user.type(input, '18450');
    expect(input).toHaveValue('18450');
  });

  it('TC-S11-13 SK sees Mark Unloaded but no gross/tare inputs', async () => {
    const id = await toAtGate();
    await api.procurement.recordGross(id, 18450);
    await toUnloaded({ vehicle: 'UP25T5678' });
    await toAtGate({ vehicle: 'DL1CAB1234' });
    const { user } = renderRoutes('/gate/weighbridge', ROUTES, { role: 'SK' });
    const btn = await screen.findByRole('button', { name: 'Mark Unloaded UK06AB1234' });
    expect(screen.queryByLabelText(/gross weight/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/tare weight/i)).not.toBeInTheDocument();
    await user.click(btn);
    await waitFor(async () => expect((await api.procurement.receipt(id)).receipt.status).toBe('UNLOADED'));
  });
});
