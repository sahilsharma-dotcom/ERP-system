import { act, screen, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { postStockMovement } from '@/lib/stock';
import { StockByZonePage } from '../pages/StockByZonePage';
import { standardZones } from './testStock';

const card = (code: string) => screen.findByTestId(`zone-card-${code}`);
const bodyRows = () => screen.getAllByRole('row').slice(1);
/** Match an element by its full text (the card splits number and count into styled spans). */
const text = (t: string | RegExp) => (_: string, el: Element | null) => !!el && el.tagName === 'P' && (typeof t === 'string' ? el.textContent === t : t.test(el.textContent ?? ''));

describe('S-40 Stock by zone screen', () => {
  beforeEach(() => standardZones());

  it('TC-S40-01 five zone cards; Bale Yard 90.00 MT · 3 items; WIP 12.00 MT', async () => {
    renderWithApp(<StockByZonePage />, { role: 'SK' });
    expect(within(await card('BALE_YARD')).getByText(text('90.00 MT · 3 items'))).toBeInTheDocument();
    expect(within(await card('WIP')).getByText(text(/^12\.00 MT/))).toBeInTheDocument();
    expect(screen.getAllByTestId(/^zone-card-/)).toHaveLength(5);
  });

  it('TC-S40-02 a zone with no stock shows 0.00 MT · 0 items', async () => {
    renderWithApp(<StockByZonePage />);
    expect(within(await card('FG_GODOWN')).getByText(text('0.00 MT · 0 items'))).toBeInTheDocument();
  });

  it('TC-S40-03 click Bale Yard → item, grade, qty, alt UOM, lots and last movement', async () => {
    const { user } = renderWithApp(<StockByZonePage />);
    await user.click(await card('WIP'));
    await user.click(await card('BALE_YARD'));
    for (const h of ['Item', 'Grade', 'On hand', 'Alt. UOM', 'Lots', 'Last movement']) expect(screen.getByRole('columnheader', { name: new RegExp(h, 'i') })).toBeInTheDocument();
    const clear = (await screen.findByRole('cell', { name: 'Clear PET' })).closest('tr')!;
    expect(within(clear).getByText('PET bottle bales')).toBeInTheDocument();
    expect(within(clear).getAllByText('60,000').length).toBeGreaterThan(0);
    expect(within(clear).getByText('240 bales')).toBeInTheDocument();
    expect(within(clear).getByText('20-Dec-2026')).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(3);
  });

  it('TC-S40-05 an item with no alt UOM shows —', async () => {
    const { user } = renderWithApp(<StockByZonePage />);
    await user.click(await card('WIP'));
    const row = (await screen.findByText('rPET flakes')).closest('tr')!;
    const altIdx = screen.getAllByRole('columnheader').findIndex((h) => /alt\. uom/i.test(h.textContent ?? ''));
    expect(within(row).getAllByRole('cell')[altIdx]).toHaveTextContent('—');
  });

  it('TC-S40-06 a held lot shows a lock; Available 10,000 and On hand 12,000', async () => {
    const { user } = renderWithApp(<StockByZonePage />);
    await user.click(await card('WIP'));
    const row = (await screen.findByText('rPET flakes')).closest('tr')!;
    expect(within(row).getByLabelText('Held stock')).toBeInTheDocument();
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');
    const cells = within(row).getAllByRole('cell');
    expect(cells[heads.findIndex((h) => /on hand/i.test(h))]).toHaveTextContent('12,000');
    expect(cells[heads.findIndex((h) => /available/i.test(h))]).toHaveTextContent('10,000');
  });

  it('TC-S40-07 "Group by lot" shows one row per lot with the lot no. column', async () => {
    const { user } = renderWithApp(<StockByZonePage />);
    await user.click(await card('WIP'));
    await screen.findByText('rPET flakes');
    expect(bodyRows()).toHaveLength(1);
    await user.click(screen.getByRole('radio', { name: 'Group by lot' }));
    expect(await screen.findByRole('columnheader', { name: /lot no\./i })).toBeInTheDocument();
    expect(await screen.findByText('PLX/LOT/26-27/0001')).toBeInTheDocument();
    expect(screen.getByText('PLX/LOT/26-27/0002')).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(2);
  });

  it('TC-S40-09 a +1,000 movement posted elsewhere updates the Bale Yard card to 91.00 MT', async () => {
    renderWithApp(<StockByZonePage />);
    expect(within(await card('BALE_YARD')).getByText(text('90.00 MT · 3 items'))).toBeInTheDocument();
    act(() => {
      postStockMovement({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD', qty: 1000, uom: 'kg', refType: 'GRN', refId: 'grn_x', refNo: 'PLX/GRN/26-27/0099' });
    });
    expect(await within(await card('BALE_YARD')).findByText(text('91.00 MT · 3 items'))).toBeInTheDocument();
  });
});
