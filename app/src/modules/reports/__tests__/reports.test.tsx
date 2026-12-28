import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithApp, loadFixture } from '@/test/helpers';
import { transact } from '@/store';
import type { Invoice, Party } from '@/types';
import { YieldReportPage } from '../pages/YieldReportPage';
import { PurchaseRegisterPage } from '../pages/PurchaseRegisterPage';
import { SalesRegisterPage } from '../pages/SalesRegisterPage';
import { DowntimeReportPage } from '../pages/DowntimeReportPage';

function captureCsv() {
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blobs.push(b as Blob); return 'blob:x'; });
  return async () => (await blobs[blobs.length - 1].text()).trim().split('\n');
}

describe('S-A0 Yield report screen', () => {
  it('TC-SA0-04 CSV matches the on-screen grouped rows; print view hides the chrome', async () => {
    loadFixture('production');
    const read = captureCsv();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const { user } = renderWithApp(<YieldReportPage />);
    const labels = await screen.findAllByTestId('yield-row-label');
    expect(labels.length).toBeGreaterThan(1);
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const lines = await read();
    expect(lines[0]).toMatch(/^Machine,/);
    const body = lines.slice(1);
    expect(body).toHaveLength(labels.length + 1); // + grand total
    expect(body.slice(0, -1).map((l) => l.split(',')[0])).toEqual(labels.map((l) => l.textContent));
    expect(body[body.length - 1]).toMatch(/^Total,/);

    // switch grouping: rows follow
    await user.selectOptions(screen.getByLabelText('Group by'), 'SHIFT');
    await waitFor(() => expect(screen.getAllByTestId('yield-row-label').map((l) => l.textContent)).toEqual(['Shift A', 'Shift B', 'Shift C']));

    // print view
    expect(screen.getByTestId('report-filters')).toHaveClass('no-print');
    expect(screen.getByTestId('print-heading')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /print/i }));
    expect(print).toHaveBeenCalled();
  });

  it('is forbidden for a Gate Security role', async () => {
    renderWithApp(<YieldReportPage />, { role: 'GS' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/role/i);
  });
});

describe('S-A1 Purchase register screen', () => {
  it('TC-SA1-03 toggling bill-level / grade-level views changes the rows', async () => {
    loadFixture('procurement');
    const { user } = renderWithApp(<PurchaseRegisterPage />);
    expect(await screen.findByRole('columnheader', { name: /bill no/i })).toBeInTheDocument();
    const billRows = screen.getAllByTestId('bill-row-no');
    expect(billRows.length).toBeGreaterThan(0);
    await user.click(screen.getByRole('radio', { name: /grade-level/i }));
    expect(await screen.findByRole('columnheader', { name: /avg ₹\/kg/i })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /bill no/i })).not.toBeInTheDocument();
    expect(screen.getAllByTestId('grade-row-name').map((e) => e.textContent)).toContain('Clear PET');
  });

  it('TC-SA1-04 filter by dealer and date, then export CSV: only the filtered rows', async () => {
    loadFixture('procurement');
    const read = captureCsv();
    const { user } = renderWithApp(<PurchaseRegisterPage />);
    await screen.findAllByTestId('bill-row-no');
    const all = screen.getAllByTestId('bill-row-no').length;
    await user.selectOptions(screen.getByLabelText('Dealer'), 'D-02');
    await waitFor(() => expect(screen.getAllByTestId('bill-row-no').length).toBeLessThan(all));
    const from = screen.getByLabelText('From') as HTMLInputElement;
    const to = (screen.getByLabelText('To') as HTMLInputElement).value;
    const cut = new Date(new Date(`${to}T00:00:00Z`).getTime() - 14 * 864e5).toISOString().slice(0, 10);
    fireEvent.change(from, { target: { value: cut } });
    await waitFor(() => expect(from.value).toBe(cut));
    const shown = screen.getAllByTestId('bill-row-no').map((e) => e.textContent);
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const lines = await read();
    const header = lines[0].split(',');
    const iDate = header.indexOf('Date');
    const iDealer = header.indexOf('Dealer');
    const body = lines.slice(1).filter((l) => !l.startsWith('Total'));
    expect(body).toHaveLength(shown.length);
    for (const l of body) {
      const cells = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, ''));
      expect(cells[iDealer]).toContain('Sharma Plastics');
      expect(cells[iDate] >= cut).toBe(true);
    }
  });
});

function seedInvoices() {
  transact((db) => {
    const mk = (id: string, name: string, stateCode: string, gstin?: string, kind: Party['kind'] = 'CUSTOMER'): Party => ({
      id, plant: 'PLX', type: 'customer', kind, name, town: 'Town', gstRegistered: !!gstin, gstin, stateCode, createdAt: '2026-12-01T00:00:00.000Z',
    });
    db.parties['C-01'] = mk('C-01', 'Himalaya Cement Works', '05', '05AAACH1111A1Z1');
    db.parties['C-02'] = mk('C-02', 'Kisan Fertilisers Ltd', '09', '09AAACK2222B1Z2');
    db.parties['B-01'] = mk('B-01', 'Rawat Scrap Traders', '05', undefined, 'SCRAP_BUYER');
    const inv = (id: string, no: string, kind: Invoice['kind'], customerId: string, pos: string, t: [number, number, number, number, number], date = '2026-12-22'): Invoice => ({
      id, plant: 'PLX', invoiceNo: no, kind, customerId, date, placeOfSupply: pos, lines: [], taxable: t[0], cgst: t[1], sgst: t[2], igst: t[3], roundOff: 0, total: t[4],
      amountInWords: '', status: 'ACTIVE', createdAt: `${date}T06:00:00.000Z`,
    });
    db.invoices.i1 = inv('i1', 'PLX/INV/26-27/0001', 'TAX', 'C-01', '05', [100000, 9000, 9000, 0, 118000]);
    db.invoices.i2 = inv('i2', 'PLX/INV/26-27/0002', 'TAX', 'C-02', '09', [50000, 0, 0, 9000, 59000]);
    db.invoices.i3 = inv('i3', 'PLX/SINV/26-27/0001', 'SCRAP', 'B-01', '05', [20000, 1800, 1800, 0, 23600]);
    db.invoices.x = { ...inv('x', 'PLM/INV/26-27/0001', 'TAX', 'C-01', '05', [1, 0, 0, 0, 1]), plant: 'PLM' };
  });
}

describe('S-A2 Sales register screen', () => {
  it('TC-SA2-01 rows show taxable, CGST, SGST, IGST and total; totals row is correct', async () => {
    seedInvoices();
    renderWithApp(<SalesRegisterPage />, { role: 'SD' });
    const table = await screen.findByRole('table');
    for (const h of ['Invoice no.', 'Date', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total']) {
      expect(within(table).getByRole('columnheader', { name: new RegExp(`^${h.replace('.', '\\.')}`, 'i') })).toBeInTheDocument();
    }
    const r1 = screen.getByText('PLX/INV/26-27/0001').closest('tr')!;
    expect(r1).toHaveTextContent('Himalaya Cement Works');
    expect(r1).toHaveTextContent('05AAACH1111A1Z1');
    expect(r1).toHaveTextContent('₹1,00,000.00');
    expect(r1).toHaveTextContent('₹9,000.00');
    expect(r1).toHaveTextContent('₹1,18,000.00');
    const r2 = screen.getByText('PLX/INV/26-27/0002').closest('tr')!;
    expect(within(r2).getByTestId('igst')).toHaveTextContent('₹9,000.00');
    expect(screen.queryByText('PLM/INV/26-27/0001')).not.toBeInTheDocument();
    const tot = screen.getByTestId('totals-row');
    expect(tot).toHaveTextContent('₹1,70,000.00'); // taxable
    expect(tot).toHaveTextContent('₹10,800.00'); // cgst = sgst
    expect(tot).toHaveTextContent('₹2,00,600.00'); // total
  });

  it('TC-SA2-02 type filter Scrap shows only /SINV/ invoices; All includes both', async () => {
    seedInvoices();
    const { user } = renderWithApp(<SalesRegisterPage />, { role: 'SD' });
    await screen.findByText('PLX/SINV/26-27/0001');
    expect(screen.getByText('PLX/INV/26-27/0001')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^scrap/i }));
    await waitFor(() => expect(screen.queryByText('PLX/INV/26-27/0001')).not.toBeInTheDocument());
    const nos = screen.getAllByTestId('invoice-no').map((e) => e.textContent);
    expect(nos).toEqual(['PLX/SINV/26-27/0001']);
    await user.click(screen.getByRole('radio', { name: /^all/i }));
    await waitFor(() => expect(screen.getAllByTestId('invoice-no')).toHaveLength(3));
  });
});

describe('S-A3 Downtime report screen', () => {
  it('TC-SA3-02 no downtime in the range → EmptyState', async () => {
    renderWithApp(<DowntimeReportPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent(/no downtime/i);
  });

  it('TC-SA3-01 shows the machine × reason pivot with totals and percentages', async () => {
    loadFixture('production');
    renderWithApp(<DowntimeReportPage />);
    const pivot = await screen.findByTestId('downtime-pivot');
    expect(within(pivot).getByRole('columnheader', { name: /total/i })).toBeInTheDocument();
    const grand = within(pivot).getByTestId('pivot-grand');
    expect(grand.textContent).toMatch(/\d/);
    expect(within(pivot).getAllByText(/100\.0%/).length).toBeGreaterThan(0);
  });
});
