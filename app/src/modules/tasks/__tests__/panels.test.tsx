import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, renderWithApp } from '@/test/helpers';

describe('MP-21 home screen', () => {
  it('TC-MP21-13 the Weighbridge Operator opens the ERP to My Next Tasks, each task linking to its record', async () => {
    asRole('WB');
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB9999', purpose: 'SCRAP_INWARD', firstWeight: 18000 });
    renderWithApp('/dashboard', { role: 'WB' });
    const panel = await screen.findByTestId('panel-my-next-tasks');
    const link = await within(panel).findByRole('link', { name: new RegExp(s.slipNo) });
    expect(link).toHaveAttribute('href', `/weighbridge?date=${s.date}`);
  });

  it('TC-MP21-14 with nothing to do the Accountant sees "All caught up"', async () => {
    renderWithApp('/dashboard', { role: 'AC' });
    const panel = await screen.findByTestId('panel-my-next-tasks');
    expect(await within(panel).findByText('All caught up')).toBeInTheDocument();
  });

  it('TC-MP21-15 the Plant Head\'s dashboard shows the morning summary with each part linking to its source screen', async () => {
    asRole('PH');
    await api.automations.run(new Date('2026-12-23T08:30:00+05:30'));
    renderWithApp('/dashboard', { role: 'PH' });
    const panel = await screen.findByTestId('panel-morning-summary');
    expect(within(panel).getByRole('link', { name: /Trucks on 22-Dec-2026/ })).toHaveAttribute('href', '/weighbridge?date=2026-12-22');
    expect(within(panel).getByRole('link', { name: /Expenses booked/ })).toHaveAttribute('href', '/accounts/day-book?date=2026-12-22');
    expect(within(panel).getByRole('link', { name: /Payments due today/ })).toHaveAttribute('href', '/procurement/receipts');
    expect(within(panel).getByRole('link', { name: /Approvals/ })).toHaveAttribute('href', '/approvals');
    expect(screen.queryByTestId('panel-my-next-tasks')).not.toBeInTheDocument();
  });

  it('TC-MP21-16 the weighbridge register opens on the day given in the link', async () => {
    asRole('WB');
    await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 15000 });
    renderWithApp('/weighbridge?date=2026-12-20', { role: 'WB' });
    expect(await screen.findByLabelText('Date')).toHaveValue('2026-12-20');
    expect(screen.queryByRole('row', { name: /UK06AB1234/ })).not.toBeInTheDocument();
  });
});
