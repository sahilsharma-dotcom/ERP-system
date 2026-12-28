import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp, asRole } from '@/test/helpers';
import { api } from '@/api';
import { listNav } from '@/app/nav.registry';
import { STANDARD, seedBales } from '@/modules/production/__tests__/testData';
import { QcQueuePage } from '../pages/QcQueuePage';

const badge = async () => Number(await listNav().find((n) => n.id === 'quality.queue')!.badge!());

async function threePending() {
  seedBales();
  asRole('SS');
  for (const shift of ['A', 'B', 'C'] as const) await api.production.submit({ ...STANDARD, shift });
}

describe('S-30 QC queue screen', () => {
  it('TC-S30-01 three pending lots, oldest first; nav badge shows 3', async () => {
    await threePending();
    renderWithApp(<QcQueuePage />, { role: 'QC' });
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(3));
    expect(screen.getAllByTestId('qc-lot').map((c) => within(c).getByTestId('lot-no').textContent)).toEqual([
      'PLX/LOT/26-27/0001', 'PLX/LOT/26-27/0002', 'PLX/LOT/26-27/0003',
    ]);
    expect(await badge()).toBe(3);
  });

  it('TC-S30-12 after a decision the lot leaves the queue and the badge drops', async () => {
    await threePending();
    const { user } = renderWithApp(<QcQueuePage />, { role: 'QC' });
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(3));
    const first = screen.getAllByTestId('qc-lot')[0];
    await user.click(within(first).getByRole('button', { name: /Pass/ }));
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(2));
    expect(await badge()).toBe(2);
  });

  it('Hold needs a remark in the decision dialog', async () => {
    await threePending();
    const { user } = renderWithApp(<QcQueuePage />, { role: 'QC' });
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(3));
    await user.click(within(screen.getAllByTestId('qc-lot')[0]).getByRole('button', { name: /Hold/ }));
    const dlg = await screen.findByRole('dialog');
    const confirm = within(dlg).getByRole('button', { name: 'Confirm hold' });
    expect(confirm).toBeDisabled();
    await user.type(within(dlg).getByLabelText(/Remarks/), 'Moisture high');
    await user.click(confirm);
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(2));
    expect((await api.quality.queue(['HOLD']))).toHaveLength(1);
  });

  it('Fail asks for Rework or Scrap', async () => {
    await threePending();
    const { user } = renderWithApp(<QcQueuePage />, { role: 'QC' });
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(3));
    await user.click(within(screen.getAllByTestId('qc-lot')[0]).getByRole('button', { name: /Fail/ }));
    const dlg = await screen.findByRole('dialog');
    await user.click(within(dlg).getByRole('radio', { name: /Scrap/ }));
    await user.type(within(dlg).getByLabelText(/Remarks/), 'Contaminated');
    await user.click(within(dlg).getByRole('button', { name: 'Confirm fail' }));
    await waitFor(() => expect(screen.getAllByTestId('qc-lot')).toHaveLength(2));
    const lots = await api.production.lots({ qcStatus: 'FAILED' });
    expect(lots[0].zoneId).toBe('PLX-SCRAP_YARD');
  });
});
