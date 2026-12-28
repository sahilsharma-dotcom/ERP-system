import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { salesApi } from '../api';
import { CustomersPage } from '../CustomersPage';
import { PriceListPage } from '../PriceListPage';

async function openNew() {
  const r = renderWithApp(<CustomersPage />, { role: 'SD', fixture: 'sales' });
  await r.user.click(await screen.findByRole('button', { name: /New customer/ }));
  return { ...r, dialog: await screen.findByRole('dialog') };
}

describe('S-70 customers screen', () => {
  it('TC-S70-06 lists the fixture customers with GST treatment', async () => {
    renderWithApp(<CustomersPage />, { role: 'SD', fixture: 'sales' });
    expect(await screen.findByText('Himalaya Cement Works')).toBeInTheDocument();
    expect(screen.getByText('Kisan Fertilisers Ltd')).toBeInTheDocument();
  });

  it('TC-S70-01 a GSTIN starting 09 derives "Uttar Pradesh", shown read-only', async () => {
    const { user, dialog } = await openNew();
    await user.type(within(dialog).getByLabelText(/GSTIN/), '09AAACK1234L1Z2');
    const state = within(dialog).getByLabelText('State');
    expect(state).toHaveValue('Uttar Pradesh');
    expect(state).toHaveAttribute('readonly');
    await user.type(within(dialog).getByLabelText(/Customer name/), 'Awadh Agro Industries');
    await user.type(within(dialog).getByLabelText(/Billing address/), 'Plot 9, Chinhat');
    await user.type(within(dialog).getByLabelText(/Billing city/), 'Lucknow');
    await user.click(within(dialog).getByRole('button', { name: 'Add customer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const c = (await salesApi.customers()).find((x) => x.name === 'Awadh Agro Industries')!;
    expect(c.stateCode).toBe('09');
    expect(c.gstin).toBe('09AAACK1234L1Z2');
  });

  it('TC-S70-02 an invalid GSTIN blocks saving with an error', async () => {
    const { user, dialog } = await openNew();
    await user.type(within(dialog).getByLabelText(/Customer name/), 'Bad GST Co');
    await user.type(within(dialog).getByLabelText(/GSTIN/), '09AAACK1234');
    await user.type(within(dialog).getByLabelText(/Billing address/), 'X');
    await user.type(within(dialog).getByLabelText(/Billing city/), 'Y');
    await user.click(within(dialog).getByRole('button', { name: 'Add customer' }));
    expect(within(dialog).getByText('Enter a valid 15-character GSTIN')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/GSTIN/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect((await salesApi.customers()).some((x) => x.name === 'Bad GST Co')).toBe(false);
  });

  it('TC-S70-03 "Shipping same as billing" copies the address; unticking makes it editable', async () => {
    const { user, dialog } = await openNew();
    await user.type(within(dialog).getByLabelText(/Billing address/), 'B-14 Parsakhera');
    await user.type(within(dialog).getByLabelText(/Billing city/), 'Bareilly');
    const ship = within(dialog).getByLabelText(/Shipping address/);
    expect(ship).toHaveValue('B-14 Parsakhera');
    expect(ship).toBeDisabled();
    expect(within(dialog).getByLabelText(/Shipping city/)).toHaveValue('Bareilly');
    await user.click(within(dialog).getByLabelText('Shipping same as billing'));
    expect(ship).toBeEnabled();
    expect(ship).toHaveValue('B-14 Parsakhera');
    await user.clear(ship);
    await user.type(ship, 'Depot 2, Rampur Road');
    expect(within(dialog).getByLabelText(/Billing address/)).toHaveValue('B-14 Parsakhera');
  });
});

describe('S-70 price list screen', () => {
  it('TC-S70-04 shows current and superseded rates per grade', async () => {
    renderWithApp(<PriceListPage />, { role: 'SD', fixture: 'sales' });
    const rows = await screen.findAllByTestId('price-row');
    const black = rows.filter((r) => r.textContent?.includes('Solid Black'));
    expect(black).toHaveLength(2);
    expect(black[0]).toHaveTextContent('₹98.00');
    expect(black[0]).toHaveTextContent('Current');
    expect(black[1]).toHaveTextContent('₹95.00');
    expect(black[1]).toHaveTextContent('Superseded');
  });

  it('TC-S70-04 add a new rate', async () => {
    const { user } = renderWithApp(<PriceListPage />, { role: 'SD', fixture: 'sales' });
    await user.click(await screen.findByRole('button', { name: /New rate/ }));
    const d = await screen.findByRole('dialog');
    await user.selectOptions(within(d).getByLabelText(/Item/), 'RPSF');
    await user.selectOptions(within(d).getByLabelText(/Grade/), 'HOLLOW');
    await user.type(within(d).getByLabelText(/List rate/), '115');
    await user.click(within(d).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await salesApi.priceFor('RPSF', 'HOLLOW')).toBe(115);
  });
});
