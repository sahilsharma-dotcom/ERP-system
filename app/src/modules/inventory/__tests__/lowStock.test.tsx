import { screen, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { LowStockPage } from '../pages/LowStockPage';
import { openStock } from './testStock';

describe('S-43 Low-stock alerts screen', () => {
  it('TC-S43-07 sorted by days of cover ascending, with item, stock, cover (1 dp), minimum and band', async () => {
    openStock([
      { itemId: 'PET_BALES', gradeId: 'CLEAR', zone: 'BALE_YARD', qty: 90000 },
      { itemId: 'PET_BALES', gradeId: 'GREEN', zone: 'BALE_YARD', qty: 90000 },
      { itemId: 'PET_BALES', gradeId: 'BROWN', zone: 'BALE_YARD', qty: 12000 },
      { itemId: 'PET_BALES', gradeId: 'MIXED', zone: 'BALE_YARD', qty: 200000 },
      { itemId: 'CONS_CAUSTIC', zone: 'STORES', qty: 1500 },
      { itemId: 'CONS_DETERGENT', zone: 'STORES', qty: 450 },
    ]);
    renderWithApp(<LowStockPage />, { role: 'PO' });
    await screen.findAllByTestId('cover-days');
    const covers = screen.getAllByTestId('cover-days').map((c) => c.textContent);
    expect(covers).toEqual(['1.8', '3.0', '3.8', '7.5']);
    const first = screen.getAllByRole('row')[1];
    expect(within(first).getByText('PET bottle bales — Clear PET')).toBeInTheDocument();
    expect(within(first).getByText('90,000 kg')).toBeInTheDocument();
    expect(within(first).getByText('1,50,000 kg')).toBeInTheDocument();
    expect(within(first).getByText('Critical')).toHaveAttribute('data-tone', 'bad');
    const caustic = screen.getByText('Caustic soda flakes').closest('tr')!;
    expect(within(caustic).getByText('Low')).toHaveAttribute('data-tone', 'warn');
    const det = screen.getByText('Wash detergent').closest('tr')!;
    expect(within(det).getByText('Below min')).toBeInTheDocument();
    expect(screen.queryByText('PET bottle bales — Green PET')).not.toBeInTheDocument();
  });
});
