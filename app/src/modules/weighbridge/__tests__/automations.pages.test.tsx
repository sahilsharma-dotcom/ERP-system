import { screen } from '@testing-library/react';
import { api } from '@/api';
import { asRole } from '@/test/helpers';
import { renderRoutes } from '@/modules/procurement/__tests__/render';
import { WeighbridgeRegisterPage } from '../pages/WeighbridgeRegisterPage';
import { WeighSlipPrintPage } from '../pages/WeighSlipPrintPage';

async function flaggedSlip() {
  asRole('WB');
  for (const tare of [6000, 6050, 5950, 6200]) {
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'RM_INWARD', firstWeight: 18000 });
    await api.weighbridge.recordSecond(s.id, tare);
  }
  return (await api.weighbridge.register()).find((s) => s.tare === 6200)!;
}

describe('MP-20 Unusual tare alert: pages', () => {
  it('TC-MP20-20 the register marks the slip with an unusual tare badge', async () => {
    const s = await flaggedSlip();
    renderRoutes('/weighbridge', { '/weighbridge': WeighbridgeRegisterPage }, { role: 'WB' });
    const row = await screen.findByRole('row', { name: new RegExp(s.slipNo) });
    expect(row).toHaveTextContent('Unusual tare');
    expect(screen.getAllByTestId('tare-alert-badge')).toHaveLength(1);
  });

  it('TC-MP20-21 the printed slip carries the alert with the average and the deviation', async () => {
    const s = await flaggedSlip();
    renderRoutes(`/weighbridge/slips/${s.id}/print`, { '/weighbridge/slips/:id/print': WeighSlipPrintPage }, { role: 'WB' });
    const note = await screen.findByTestId('tare-alert');
    expect(note).toHaveTextContent('3.3% above');
    expect(note).toHaveTextContent('6,000 kg over 3 past visits');
  });
});
