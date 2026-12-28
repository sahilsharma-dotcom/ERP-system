import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { api } from '@/api';
import { loadFixture } from '@/test/helpers';
import { getDb } from '@/store/db';
import { istDate } from '@/lib/time';
import { ReceiptsPage } from '../pages/ReceiptsPage';
import { ReceiptDetailPage } from '../pages/ReceiptDetailPage';
import { dealersOnly, toSorted } from './flow';
import { renderRoutes } from './render';

const ROUTES = { '/procurement/receipts': ReceiptsPage, '/procurement/receipts/:id': ReceiptDetailPage };
const table = () => screen.getAllByRole('table')[0];
const bodyRows = () => within(table()).getAllByRole('row').slice(1);

describe('S-18 receipts list', () => {
  beforeEach(() => loadFixture('procurement'));

  it('TC-S18-01 columns', async () => {
    renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    const heads = within(table()).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Receipt no.', 'Date', 'Vehicle', 'Dealer', 'Net kg', 'Accepted kg', 'Value', 'Status', 'Age']);
  });

  it('TC-S18-02 an AT_GATE receipt shows — for net, accepted and value', async () => {
    renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    const row = bodyRows().find((r) => r.textContent?.includes('UK06CA4521'))!;
    const cells = within(row).getAllByRole('cell').map((c) => c.textContent);
    expect(cells.slice(4, 7)).toEqual(['—', '—', '—']);
  });

  it('TC-S18-03 one chip per status with counts; "Rate Pending" filters', async () => {
    const { user } = renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    const group = screen.getByRole('group', { name: 'Status filter' });
    const all = Object.values(getDb().scrapReceipts);
    for (const [label, st] of [['At Gate', 'AT_GATE'], ['Sorted', 'SORTED'], ['Rate Pending', 'RATE_PENDING_APPROVAL'], ['Paid', 'PAID'], ['Billed', 'BILLED']]) {
      const chip = within(group).getByRole('button', { name: new RegExp(`^${label}`) });
      expect(chip).toHaveTextContent(String(all.filter((r) => r.status === st).length));
    }
    await user.click(within(group).getByRole('button', { name: /^Rate Pending/ }));
    const rows = bodyRows();
    expect(rows).toHaveLength(all.filter((r) => r.status === 'RATE_PENDING_APPROVAL').length);
    for (const r of rows) expect(r).toHaveTextContent('Rate Pending');
  });

  it('TC-S18-04 search, dealer and date range combine with AND', async () => {
    const { user } = renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    await user.type(screen.getByRole('searchbox'), 'UK06');
    for (const r of bodyRows()) expect(r).toHaveTextContent('UK06');
    await user.selectOptions(screen.getByLabelText('Dealer filter'), 'D-01');
    const expectRows = (from?: string, to?: string) => Object.values(getDb().scrapReceipts).filter((r) => r.dealerId === 'D-01' && r.vehicleNo.includes('UK06')
      && (!from || istDate(r.inAt) >= from) && (!to || istDate(r.inAt) <= to)).length;
    const n = expectRows();
    const shown = () => (screen.queryByTestId('empty-state') ? 0 : Number((screen.queryByText(/^\d+–\d+ of \d+$/)?.textContent ?? '').split(' of ')[1]) || bodyRows().length);
    expect(shown()).toBe(n);
    for (const r of bodyRows().filter(() => n > 0)) expect(r).toHaveTextContent('Gupta Traders');
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-11-15' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-12-10' } });
    expect(shown()).toBe(expectRows('2026-11-15', '2026-12-10'));
  });

  it('TC-S18-05 clicking a SORTED row opens the detail at Deductions', async () => {
    const { user } = renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    await user.click(within(screen.getByRole('group', { name: 'Status filter' })).getByRole('button', { name: /^Sorted/ }));
    await user.click(bodyRows()[0]);
    await screen.findByRole('region', { name: 'Deductions' });
    expect(screen.getAllByText('Deductions').map((n) => n.closest('li')).find(Boolean)).toHaveAttribute('aria-current', 'step');
  });

  it('TC-S18-08 CSV export holds only the filtered rows', async () => {
    let blob: Blob | undefined;
    const spy = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blob = b as Blob; return 'blob:x'; });
    const { user } = renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    await user.click(within(screen.getByRole('group', { name: 'Status filter' })).getByRole('button', { name: /^Rate Pending/ }));
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const text = await blob!.text();
    const lines = text.trim().split('\n');
    expect(lines).toHaveLength(1 + Object.values(getDb().scrapReceipts).filter((r) => r.status === 'RATE_PENDING_APPROVAL').length);
    expect(lines[0]).toContain('Receipt no.');
    spy.mockRestore();
  });

  it('TC-S17-07 Dues tab: due-today and overdue badges with matching counts', async () => {
    const { user } = renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    await user.click(await screen.findByRole('tab', { name: /dues/i }));
    const dues = await api.procurement.dues();
    const overdue = dues.filter((d) => d.bucket === 'OVERDUE').length;
    const today = dues.filter((d) => d.bucket === 'DUE_TODAY').length;
    expect(overdue).toBeGreaterThan(0);
    expect(today).toBeGreaterThan(0);
    expect(await screen.findByTestId('overdue-count')).toHaveTextContent(`${overdue} overdue`);
    expect(screen.getByTestId('due-today-count')).toHaveTextContent(`${today} due today`);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByText('Overdue', { selector: 'span' }).length).toBeGreaterThanOrEqual(overdue);
    expect(within(panel).getAllByText('Due today').length).toBe(today);
    expect(within(panel).getAllByText('Due today')[0].closest('[data-tone]')).toHaveAttribute('data-tone', 'bad');
  });
});

describe('S-18 stuck rows', () => {
  it('TC-S18-07 a stuck row shows the amber clock with "In <status> for 4 h 1 min"', async () => {
    dealersOnly();
    await toSorted();
    vi.setSystemTime(new Date(Date.now() + 241 * 60000));
    renderRoutes('/procurement/receipts', ROUTES, { role: 'PO' });
    expect(await screen.findByRole('img', { name: 'In Sorted for 4 h 1 min' })).toBeInTheDocument();
  });
});
