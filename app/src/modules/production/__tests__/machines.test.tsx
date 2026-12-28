import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp } from '@/test/helpers';
import { api } from '@/api';
import { MachinesPage } from '../pages/MachinesPage';

describe('S-20 machine master screen', () => {
  it('TC-S20-01 machines grouped by stage in process order', async () => {
    renderWithApp(<MachinesPage />);
    await screen.findByTestId('machine-row-PLX-HW-02');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '');
    const order = ['Bale Opening', 'Sorting', 'Grinding', 'Hot Wash', 'Drying', 'Fibre Spinning', 'Extrusion'];
    expect(headings).toHaveLength(order.length);
    order.forEach((name, i) => expect(headings[i]).toContain(name));
    const hot = screen.getByRole('region', { name: /Hot Wash/ });
    expect(within(hot).getByText('Wash Line 2')).toBeInTheDocument();
    expect(within(hot).queryByText('Grinder 1')).not.toBeInTheDocument();
  });

  it('TC-S20-02 columns', async () => {
    renderWithApp(<MachinesPage />);
    const table = (await screen.findAllByRole('table'))[0];
    const cols = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(cols).toEqual(expect.arrayContaining(['Code', 'Name', 'Stage', 'Capacity (kg/hr)', 'Target yield %', 'Status']));
  });

  it('TC-S20-03 PH edits Wash Line 2 target to 86 through api.machines.update', async () => {
    const spy = vi.spyOn(api.machines, 'update');
    const { user } = renderWithApp(<MachinesPage />, { role: 'PH' });
    await user.click(await screen.findByRole('button', { name: 'Edit Wash Line 2' }));
    const target = await screen.findByLabelText('Target yield %');
    await user.clear(target);
    await user.type(target, '86');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(screen.getByTestId('machine-row-PLX-HW-02')).getByText('86%')).toBeInTheDocument());
    expect(spy).toHaveBeenCalledWith('PLX-HW-02', expect.objectContaining({ targetYield: 86 }));
    spy.mockRestore();
  });

  it('TC-S20-04 SS sees target and status read-only', async () => {
    renderWithApp(<MachinesPage />, { role: 'SS' });
    await screen.findByTestId('machine-row-PLX-HW-02');
    expect(screen.queryAllByRole('button', { name: /^Edit / })).toHaveLength(0);
    expect(within(screen.getByTestId('machine-row-PLX-HW-02')).getByText('85%')).toBeInTheDocument();
  });
});
