import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { visibleNav } from '@/app/nav.registry';
import { asRole } from '@/test/helpers';
import { renderRoutes } from '@/modules/procurement/__tests__/render';
import { WeighbridgeRegisterPage } from '../pages/WeighbridgeRegisterPage';
import { WeighSlipPrintPage } from '../pages/WeighSlipPrintPage';

const ROUTES = { '/weighbridge': WeighbridgeRegisterPage, '/weighbridge/slips/:id/print': WeighSlipPrintPage };

describe('Weighbridge register page', () => {
  it('TC-MP11-20 the operator starts a weigh slip and sees it Open in the register', async () => {
    const { user } = renderRoutes('/weighbridge', ROUTES, { role: 'WB' });
    await user.click(await screen.findByRole('button', { name: /new weigh slip/i }));
    const form = within(await screen.findByRole('dialog'));
    await user.type(form.getByLabelText('Vehicle no.'), 'UK06AB1234');
    await user.selectOptions(form.getByLabelText('Purpose'), 'RM_INWARD');
    await user.type(form.getByLabelText('Party'), 'Shree Polymers');
    await user.type(form.getByLabelText('First weight'), '18450');
    await user.click(form.getByRole('button', { name: /save first weight/i }));
    const row = await screen.findByRole('row', { name: /UK06AB1234/ });
    expect(row).toHaveTextContent('PLX/WBS/26-27/0001');
    expect(row).toHaveTextContent('RM inward');
    expect(row).toHaveTextContent('Shree Polymers');
    expect(row).toHaveTextContent('Open');
  });

  it('TC-MP11-21 capturing the second weight completes the slip with gross, tare and net', async () => {
    asRole('WB');
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
    const { user } = renderRoutes('/weighbridge', ROUTES, { role: 'WB' });
    await user.click(await screen.findByRole('button', { name: 'Second weight UK06AB1234' }));
    const dlg = within(await screen.findByRole('dialog'));
    await user.type(dlg.getByLabelText('Second weight'), '21350');
    expect(dlg.getByText('14,250 kg')).toBeInTheDocument();
    await user.click(dlg.getByRole('button', { name: /save second weight/i }));
    await waitFor(() => expect(screen.getByRole('row', { name: /UK06AB1234/ })).toHaveTextContent('Complete'));
    const row = screen.getByRole('row', { name: /UK06AB1234/ });
    for (const t of ['21,350 kg', '7,100 kg', '14,250 kg']) expect(row).toHaveTextContent(t);
  });

  it('TC-MP11-22 an out-of-range weight shows the validation message and blocks save', async () => {
    const { user } = renderRoutes('/weighbridge', ROUTES, { role: 'WB' });
    await user.click(await screen.findByRole('button', { name: /new weigh slip/i }));
    const form = within(await screen.findByRole('dialog'));
    await user.type(form.getByLabelText('First weight'), '75000');
    expect(form.getByRole('alert')).toHaveTextContent('First weight must be between 1,000 and 60,000 kg');
    expect(form.getByRole('button', { name: /save first weight/i })).toBeDisabled();
  });

  it('TC-MP11-23 the fee field appears only for Empty/Other, and capture fills a valid reading', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { user } = renderRoutes('/weighbridge', ROUTES, { role: 'WB' });
    await user.click(await screen.findByRole('button', { name: /new weigh slip/i }));
    const form = within(await screen.findByRole('dialog'));
    expect(form.queryByLabelText('Fee')).not.toBeInTheDocument();
    await user.selectOptions(form.getByLabelText('Purpose'), 'OTHER');
    await user.type(form.getByLabelText('Vehicle no.'), 'UP25T5678');
    await user.type(form.getByLabelText('Fee'), '150');
    await user.click(form.getByRole('button', { name: 'Capture from weighbridge' }));
    const v = Number((form.getByLabelText('First weight') as HTMLInputElement).value);
    expect(v).toBeGreaterThanOrEqual(1000);
    expect(v).toBeLessThanOrEqual(60000);
    vi.mocked(Math.random).mockRestore();
    await user.click(form.getByRole('button', { name: /save first weight/i }));
    await waitFor(async () => expect((await api.weighbridge.register())[0]).toMatchObject({ purpose: 'OTHER', fee: 150, firstWeight: v }));
  });

  it('TC-MP11-24 the printed slip shows slip no, vehicle, party, purpose, weights, both times and operator', async () => {
    asRole('WB');
    const { id } = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18450, partyName: 'Gupta Traders' });
    vi.setSystemTime(new Date('2026-12-23T10:45:00+05:30'));
    await api.weighbridge.recordSecond(id, 6200);
    renderRoutes(`/weighbridge/slips/${id}/print`, ROUTES, { role: 'WB' });
    const sheet = await screen.findByTestId('print-sheet');
    for (const t of ['PLX/WBS/26-27/0001', 'UK06AB1234', 'Gupta Traders', 'Scrap inward', '18,450 kg', '6,200 kg', '12,250 kg',
      '23-Dec-2026 10:00', '23-Dec-2026 10:45', 'Sunil Yadav']) expect(sheet).toHaveTextContent(t);
  });

  it('TC-MP11-25 Weighbridge Operator and Plant Head see the register in navigation on both plants; others do not', () => {
    const has = () => visibleNav({ plant: 'PLX', role: 'WB' }).some((n) => n.path === '/weighbridge');
    expect(has()).toBe(true);
    for (const plant of ['PLX', 'PLM'] as const) {
      expect(visibleNav({ plant, role: 'PH' }).some((n) => n.path === '/weighbridge')).toBe(true);
      expect(visibleNav({ plant, role: 'WB' }).some((n) => n.path === '/weighbridge')).toBe(true);
    }
    for (const role of ['SD', 'GS', 'PO'] as const) expect(visibleNav({ plant: 'PLX', role }).some((n) => n.path === '/weighbridge')).toBe(false);
  });

  it('TC-MP11-26 a Plant Head can view the register for another day', async () => {
    asRole('WB');
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    const { user } = renderRoutes('/weighbridge', ROUTES, { role: 'PH' });
    expect(await screen.findByRole('row', { name: /UK06AB1234/ })).toBeInTheDocument();
    const date = screen.getByLabelText('Date');
    await user.clear(date);
    await user.type(date, '2026-12-20');
    await waitFor(() => expect(screen.queryByRole('row', { name: /UK06AB1234/ })).not.toBeInTheDocument());
  });
});
