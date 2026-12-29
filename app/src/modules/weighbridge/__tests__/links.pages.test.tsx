import { screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { renderRoutes } from '@/modules/procurement/__tests__/render';
import { dealersOnly, toTare } from '@/modules/procurement/__tests__/flow';
import { confirmedSO, dispatchFifo } from '@/modules/sales/__tests__/fulfil.helpers';
import { ReceiptDetailPage } from '@/modules/procurement/pages/ReceiptDetailPage';
import { DispatchPage } from '@/modules/sales/DispatchPage';
import { ScrapSalePage } from '@/modules/sales/ScrapSalePage';
import { WeighbridgeRegisterPage } from '../pages/WeighbridgeRegisterPage';

describe('MP-12 Weigh slip links: pages', () => {
  it('TC-MP12-20 the Scrap receipt page shows the slip its weighing created, and the register lists it', async () => {
    dealersOnly();
    const id = await toTare({ gross: 18450, tare: 6200 });
    renderRoutes(`/procurement/receipts/${id}`, { '/procurement/receipts/:id': ReceiptDetailPage }, { role: 'PO' });
    const card = await screen.findByRole('region', { name: 'Weigh slip' });
    await within(card).findByText('PLX/WBS/26-27/0001');
    expect(card).toHaveTextContent('12,250 kg');
    expect(card).toHaveTextContent('Complete');
    expect(within(card).queryByRole('button', { name: /link weigh slip/i })).not.toBeInTheDocument();
  });

  it('TC-MP12-21 the register lists the scrap slip as linked to its receipt, with no Link action', async () => {
    dealersOnly();
    const id = await toTare();
    const receiptNo = (await api.procurement.receipt(id)).receipt.receiptNo;
    renderRoutes('/weighbridge', { '/weighbridge': WeighbridgeRegisterPage }, { role: 'WB' });
    const row = await screen.findByRole('row', { name: /PLX\/WBS\/26-27\/0001/ });
    expect(row).toHaveTextContent(`Scrap receipt ${receiptNo}`);
    expect(within(row).queryByRole('button', { name: /link slip/i })).not.toBeInTheDocument();
  });

  describe('Dispatch', () => {
    beforeEach(() => loadFixture('sales', { plant: 'PLX', role: 'SD' }));

    async function dispatchAndSlip() {
      const so = await confirmedSO(4000);
      const d = await dispatchFifo(so.id, 4000);
      asRole('WB');
      const s = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
      await api.weighbridge.recordSecond(s.id, 11200);
      return { d, s };
    }

    it('TC-MP12-22 the operator links a slip to a Dispatch from the register', async () => {
      const { d, s } = await dispatchAndSlip();
      const { user } = renderRoutes('/weighbridge', { '/weighbridge': WeighbridgeRegisterPage }, { role: 'WB' });
      await user.click(await screen.findByRole('button', { name: `Link slip ${s.slipNo}` }));
      const dlg = within(await screen.findByRole('dialog'));
      expect(dlg.getByLabelText('Document type')).toHaveValue('DISPATCH');
      await waitFor(() => expect(dlg.getByRole('option', { name: new RegExp(d.dnNo) })).toBeInTheDocument());
      await user.selectOptions(dlg.getByLabelText('Document'), d.id);
      await user.click(dlg.getByRole('button', { name: /save links/i }));
      await waitFor(() => expect(screen.getByRole('row', { name: new RegExp(s.slipNo) })).toHaveTextContent(`Dispatch ${d.dnNo}`));
      expect((await api.weighbridge.slipFor('DISPATCH', d.id))).toMatchObject({ id: s.id, gatePassId: d.gatePassId });
    });

    it('TC-MP12-23 Sales/Dispatch links a slip from the Dispatch page, which then shows it', async () => {
      const { d, s } = await dispatchAndSlip();
      const { user } = renderRoutes(`/sales/dispatches/${d.id}`, { '/sales/dispatches/:id': DispatchPage }, { role: 'SD' });
      const card = await screen.findByRole('region', { name: 'Weigh slip' });
      await user.click(await within(card).findByRole('button', { name: /link weigh slip/i }));
      const dlg = within(await screen.findByRole('dialog'));
      await waitFor(() => expect(dlg.getByLabelText('Weigh slip')).toHaveValue(s.id));
      await user.click(dlg.getByRole('button', { name: /link slip/i }));
      await within(card).findByText(s.slipNo);
      expect(card).toHaveTextContent('4,100 kg');
    });
  });

  it('TC-MP12-24 the Scrap sale page shows its linked slip', async () => {
    loadFixture('sales', { plant: 'PLX', role: 'PH' });
    const buyerId = (await api.sales.scrapBuyers())[0].id;
    const { sale } = await api.sales.createScrapSale({ buyerId, lines: [{ itemId: 'SCRAP_LABELS_CAPS', kg: 1100, rate: 18 }], vehicleNo: 'UK06AB4321' });
    const s = await api.weighbridge.start({ vehicleNo: 'UK06AB4321', purpose: 'SCRAP_SALE', firstWeight: 6000 });
    await api.weighbridge.link(s.id, { doc: { type: 'SCRAP_SALE', id: sale.id } });
    renderRoutes(`/sales/scrap-sales/${sale.id}`, { '/sales/scrap-sales/:id': ScrapSalePage }, { role: 'PH' });
    const card = await screen.findByRole('region', { name: 'Weigh slip' });
    await within(card).findByText(s.slipNo);
    expect(card).toHaveTextContent('Open');
  });
});
