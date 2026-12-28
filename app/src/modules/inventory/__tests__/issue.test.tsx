import { screen, within } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { getStock } from '@/lib/stock';
import { getDb } from '@/store/db';
import { MaterialIssuePage } from '../pages/MaterialIssuePage';
import { openStock } from './testStock';

describe('S-44 Material issue screen', () => {
  beforeEach(() => openStock([{ itemId: 'SPARE_GRINDER_BLADE', zone: 'STORES', qty: 12, uom: 'nos' }]));

  it('TC-S44-01 the item dropdown lists only CONSUMABLE items in Stores', async () => {
    renderWithApp(<MaterialIssuePage />, { role: 'SK' });
    const select = screen.getByLabelText('Item');
    await within(select).findByRole('option', { name: /Grinder blade set/ });
    const values = within(select).getAllByRole('option').map((o) => (o as HTMLOptionElement).value).filter(Boolean);
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((v) => getDb().items[v].category === 'CONSUMABLE')).toBe(true);
    expect(values).not.toContain('PET_BALES');
    expect(within(select).getByRole('option', { name: /Grinder blade set · 12 nos in stock/ })).toBeInTheDocument();
  });

  it('issues 5 nos to Grinder 1 and lists the MI document', async () => {
    const { user } = renderWithApp(<MaterialIssuePage />, { role: 'SK' });
    await within(screen.getByLabelText('Item')).findByRole('option', { name: /Grinder blade set/ });
    await user.selectOptions(screen.getByLabelText('Item'), 'SPARE_GRINDER_BLADE');
    await user.type(screen.getByLabelText('Quantity'), '5');
    await within(screen.getByLabelText('Machine')).findByRole('option', { name: /Grinder 1/ });
    await user.selectOptions(screen.getByLabelText('Machine'), 'PLX-GR-01');
    await user.type(screen.getByLabelText('Requested by'), 'Vikram Rawat');
    await user.click(screen.getByRole('button', { name: /issue material/i }));
    expect(await screen.findByText('PLX/MI/26-27/0001')).toBeInTheDocument();
    expect(getStock({ itemId: 'SPARE_GRINDER_BLADE', zoneId: 'PLX-STORES' })).toBe(7);
  });

  it('a missing machine is flagged inline', async () => {
    const { user } = renderWithApp(<MaterialIssuePage />, { role: 'SK' });
    await within(screen.getByLabelText('Item')).findByRole('option', { name: /Grinder blade set/ });
    await user.selectOptions(screen.getByLabelText('Item'), 'SPARE_GRINDER_BLADE');
    await user.type(screen.getByLabelText('Quantity'), '50');
    await user.click(screen.getByRole('button', { name: /issue material/i }));
    expect(screen.getByText('Only 12 nos in Stores')).toBeInTheDocument();
    expect(screen.getByText('Pick the machine the material is issued to')).toBeInTheDocument();
  });
});
