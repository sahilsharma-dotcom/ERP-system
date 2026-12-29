import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';
import { renderRoutes } from '@/modules/procurement/__tests__/render';
import { DispatchPage } from '../DispatchPage';
import { confirmedSO, dispatchFifo } from './fulfil.helpers';

async function heldDispatch(net = 3900) {
  const so = await confirmedSO(4000);
  const d = await dispatchFifo(so.id, 4000);
  await api.sales.createInvoice(d.id);
  asRole('WB');
  const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 3000 + net });
  await api.weighbridge.link(s.id, { doc: { type: 'DISPATCH', id: d.id } });
  await api.weighbridge.recordSecond(s.id, 3000);
  return d;
}

describe('MP-14 Weight hold: pages', () => {
  beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

  it('TC-MP14-10 the Dispatch page shows loaded net vs invoiced weight, the difference and the hold', async () => {
    const d = await heldDispatch(3900);
    renderRoutes(`/sales/dispatches/${d.id}`, { '/sales/dispatches/:id': DispatchPage }, { role: 'SD' });
    const card = await screen.findByRole('region', { name: 'Loaded vs invoiced weight' });
    await within(card).findByText('3,900 kg');
    expect(card).toHaveTextContent('Invoiced');
    expect(card).toHaveTextContent('4,000 kg');
    expect(card).toHaveTextContent('-100 kg (-2.50%)');
    expect(card).toHaveTextContent('On weight hold');
  });

  it('TC-MP14-11 the Plant Head releases the hold from the inbox with a reason', async () => {
    const d = await heldDispatch(3900);
    const { user } = renderWithApp('/approvals', { role: 'PH' });
    const tab = await screen.findByRole('tab', { name: /Weight holds/ });
    await user.click(tab);
    const detail = await screen.findByTestId('weight-hold-detail');
    expect(detail).toHaveTextContent(d.dnNo);
    await user.type(within(detail).getByLabelText('Release reason'), 'Customer accepts');
    await user.click(screen.getByRole('button', { name: /Approve/ }));
    await waitFor(async () => {
      expect((await api.sales.dispatchWeight(d.id)).hold).toMatchObject({ status: 'APPROVED', reason: 'Customer accepts' });
    });
  });
});
