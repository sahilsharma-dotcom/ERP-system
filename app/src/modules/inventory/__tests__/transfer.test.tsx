import { screen } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { getStock } from '@/lib/stock';
import { ZoneTransferPage } from '../pages/ZoneTransferPage';
import { openStock } from './testStock';

describe('S-42 Zone transfer screen', () => {
  beforeEach(() =>
    openStock([
      { itemId: 'PET_BALES', gradeId: 'CLEAR', zone: 'BALE_YARD', qty: 90000 },
      { itemId: 'REUSABLE_PET', zone: 'WIP', qty: 1000 },
    ]),
  );

  it('TC-S42-01 picking item, grade and from-zone shows the available qty', async () => {
    const { user } = renderWithApp(<ZoneTransferPage />, { role: 'SK' });
    await screen.findByRole('option', { name: /PET bottle bales/ });
    await user.selectOptions(screen.getByLabelText('Item'), 'PET_BALES');
    await user.selectOptions(await screen.findByLabelText('Grade'), 'CLEAR');
    await user.selectOptions(screen.getByLabelText('From zone'), 'PLX-BALE_YARD');
    expect(await screen.findByTestId('available-qty')).toHaveTextContent('Available 90,000 kg');
  });

  it('posts a transfer and lists it', async () => {
    const { user } = renderWithApp(<ZoneTransferPage />, { role: 'SK' });
    await screen.findByRole('option', { name: /Reusable PET fines/ });
    await user.selectOptions(screen.getByLabelText('Item'), 'REUSABLE_PET');
    await user.selectOptions(screen.getByLabelText('From zone'), 'PLX-WIP');
    await user.selectOptions(screen.getByLabelText('To zone'), 'PLX-BALE_YARD');
    expect(await screen.findByTestId('available-qty')).toHaveTextContent('Available 1,000 kg');
    await user.type(screen.getByLabelText('Quantity'), '300');
    await user.click(screen.getByRole('button', { name: /post transfer/i }));
    expect(await screen.findByText('PLX/ZT/26-27/0001')).toBeInTheDocument();
    expect(getStock({ itemId: 'REUSABLE_PET', zoneId: 'PLX-BALE_YARD' })).toBe(300);
  });

  it('blocks from = to and qty above available inline', async () => {
    const { user } = renderWithApp(<ZoneTransferPage />, { role: 'SK' });
    await screen.findByRole('option', { name: /Reusable PET fines/ });
    await user.selectOptions(screen.getByLabelText('Item'), 'REUSABLE_PET');
    await user.selectOptions(screen.getByLabelText('From zone'), 'PLX-WIP');
    await user.selectOptions(screen.getByLabelText('To zone'), 'PLX-WIP');
    await screen.findByTestId('available-qty');
    await user.type(screen.getByLabelText('Quantity'), '5000');
    await user.click(screen.getByRole('button', { name: /post transfer/i }));
    expect(screen.getByText('From and To zones must be different')).toBeInTheDocument();
    expect(screen.getByText('Only 1,000 kg available')).toBeInTheDocument();
  });
});
