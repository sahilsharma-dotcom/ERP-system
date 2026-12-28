import { screen, waitFor, within } from '@testing-library/react';
import { loadFixture } from '@/test/helpers';
import { getDb } from '@/store/db';
import { DealersPage } from '../pages/DealersPage';
import { DealerDetailPage } from '../pages/DealerDetailPage';
import { renderRoutes } from './render';

const ROUTES = { '/procurement/dealers': DealersPage, '/procurement/dealers/:id': DealerDetailPage };
beforeEach(() => loadFixture('procurement'));

describe('S-19 dealer master', () => {
  it('TC-S19-01 list columns, GST badge and "—" for unregistered GSTIN', async () => {
    renderRoutes('/procurement/dealers', ROUTES, { role: 'PO' });
    const t = await screen.findByRole('table');
    await waitFor(() => expect(within(t).getAllByRole('row').length).toBeGreaterThan(10));
    expect(within(t).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Dealer', 'Town', 'Mobile', 'GST', 'GSTIN', 'Trucks (90 d)', 'Total kg (90 d)', 'Dues']);
    const gupta = within(t).getAllByRole('row').find((r) => r.textContent?.includes('Gupta Traders'))!;
    expect(gupta).toHaveTextContent('Unregistered');
    expect(within(gupta).getAllByRole('cell')[4]).toHaveTextContent('—');
    const sharma = within(t).getAllByRole('row').find((r) => r.textContent?.includes('Sharma Plastics'))!;
    expect(sharma).toHaveTextContent('Registered');
    expect(sharma).toHaveTextContent('05AABCS1234F1Z5');
    expect(Number(within(sharma).getAllByRole('cell')[5].textContent)).toBeGreaterThan(0);
  });

  it('TC-S19-06 unregistered saves without GSTIN; registered with a bad GSTIN is blocked', async () => {
    const { user } = renderRoutes('/procurement/dealers', ROUTES, { role: 'PO' });
    await user.click(await screen.findByRole('button', { name: /new dealer/i }));
    let dlg = await screen.findByRole('dialog');
    await user.type(within(dlg).getByLabelText(/dealer name/i), 'Raza Plastics');
    await user.selectOptions(within(dlg).getByLabelText(/town/i), 'Moradabad');
    await user.click(within(dlg).getByRole('switch'));
    await user.type(within(dlg).getByLabelText(/gstin/i), '09AAFFR12');
    await user.click(within(dlg).getByRole('button', { name: 'Save dealer' }));
    expect(await within(dlg).findByText('Enter a valid 15-character GSTIN')).toBeInTheDocument();
    expect(Object.values(getDb().parties).some((p) => p.name === 'Raza Plastics')).toBe(false);
    await user.click(within(dlg).getByRole('switch'));
    await user.click(within(dlg).getByRole('button', { name: 'Save dealer' }));
    await waitFor(() => expect(Object.values(getDb().parties).find((p) => p.name === 'Raza Plastics')).toMatchObject({ gstRegistered: false, stateCode: '09' }));
    dlg = screen.queryByRole('dialog')!;
    expect(dlg).toBeNull();
  });

  it('registered with a valid GSTIN derives the state', async () => {
    const { user } = renderRoutes('/procurement/dealers', ROUTES, { role: 'PO' });
    await user.click(await screen.findByRole('button', { name: /new dealer/i }));
    const dlg = await screen.findByRole('dialog');
    await user.type(within(dlg).getByLabelText(/dealer name/i), 'Doon Polymers');
    await user.selectOptions(within(dlg).getByLabelText(/town/i), 'Kashipur');
    await user.click(within(dlg).getByRole('switch'));
    await user.type(within(dlg).getByLabelText(/gstin/i), '05aabcd1234e1z9');
    expect(within(dlg).getByText(/State: Uttarakhand/)).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Save dealer' }));
    await waitFor(() => expect(Object.values(getDb().parties).find((p) => p.name === 'Doon Polymers')).toMatchObject({ gstin: '05AABCD1234E1Z9', stateCode: '05' }));
  });

  it('TC-S19-07 detail tabs', async () => {
    renderRoutes('/procurement/dealers/D-01', ROUTES, { role: 'PO' });
    await screen.findByRole('tablist');
    expect(screen.getAllByRole('tab').map((t) => t.textContent?.replace(/\d+$/, '').trim())).toEqual(['Profile', 'Receipts', 'Rate history', 'Dues']);
  });

  it('TC-S19-08 rate history: one series per supplied grade, points = approved receipts', async () => {
    const { user } = renderRoutes('/procurement/dealers/D-01', ROUTES, { role: 'PO' });
    await user.click(await screen.findByRole('tab', { name: /rate history/i }));
    const approved = Object.values(getDb().scrapReceipts).filter((r) => r.dealerId === 'D-01' && ['APPROVED', 'BILLED', 'PAID'].includes(r.status));
    const grades = ['CLEAR', 'GREEN', 'BROWN', 'MIXED'].filter((g) => approved.some((r) => r.lines.some((l) => l.gradeId === g && l.acceptedKg && l.finalRate)));
    for (const g of grades) {
      const chip = await screen.findByTestId(`series-${g}`);
      expect(Number(chip.dataset.points)).toBe(approved.filter((r) => r.lines.some((l) => l.gradeId === g && l.acceptedKg && l.finalRate)).length);
    }
    expect(screen.queryByTestId('series-REJECTS')).not.toBeInTheDocument();
  });
});
