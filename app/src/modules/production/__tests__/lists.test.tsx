import { screen, within, waitFor } from '@testing-library/react';
import { renderWithApp, loadFixture } from '@/test/helpers';
import { api } from '@/api';
import { ShiftLogsPage } from '../pages/ShiftLogsPage';
import { LotsPage } from '../pages/LotsPage';
import { LineBoardPage } from '../pages/LineBoardPage';
import { STANDARD, seedBales } from './testData';

describe('S-23 shift log list', () => {
  beforeEach(() => loadFixture('production'));

  it('TC-S23-01 columns', async () => {
    renderWithApp(<ShiftLogsPage />);
    const table = await screen.findByRole('table');
    const cols = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(cols).toEqual(['Date', 'Shift', 'Machine', 'Input', 'Output', 'Waste', 'Yield %', 'Downtime', 'Supervisor', 'Lot']);
  });

  it('TC-S23-02 yield cells are coloured by band against the machine target', async () => {
    renderWithApp(<ShiftLogsPage />);
    await screen.findAllByTestId('yield-cell');
    const rows = await api.production.list();
    for (const cell of screen.getAllByTestId('yield-cell')) {
      const row = rows.find((r) => r.id === cell.getAttribute('data-log'))!;
      expect(cell).toHaveAttribute('data-band', row.band);
    }
  });

  it('TC-S23-03 "Below target only" keeps rows with yield < target', async () => {
    const { user } = renderWithApp(<ShiftLogsPage />);
    await screen.findAllByTestId('yield-cell');
    await user.click(screen.getByRole('switch', { name: 'Below target only' }));
    const expected = (await api.production.list({ belowTarget: true })).length;
    await waitFor(() => expect(screen.getByTestId('log-count')).toHaveTextContent(`${expected.toLocaleString('en-IN')} logs`));
    for (const cell of screen.getAllByTestId('yield-cell')) expect(cell.getAttribute('data-band')).not.toBe('GREEN');
  });

  it('TC-S23-04 stage + machine + last 7 days', async () => {
    const { user } = renderWithApp(<ShiftLogsPage />);
    await screen.findAllByTestId('yield-cell');
    await user.selectOptions(screen.getByLabelText('Stage'), 'HOT_WASH');
    await user.selectOptions(screen.getByLabelText('Machine'), 'PLX-HW-02');
    await user.click(screen.getByRole('radio', { name: 'Last 7 days' }));
    const expected = await api.production.list({ stage: 'HOT_WASH', machineId: 'PLX-HW-02', from: '2026-12-17', to: '2026-12-23' });
    await waitFor(() => expect(screen.getByTestId('log-count')).toHaveTextContent(`${expected.length} logs`));
    expect(expected.length).toBe(18);
    const table = screen.getByRole('table');
    within(table).getAllByRole('row').slice(1).forEach((r) => expect(r).toHaveTextContent('Wash Line 2'));
  });

  it('TC-S23-05 clicking a row opens a read-only detail with movements and the lot link', async () => {
    loadFixture('production');
    const lotLog = (await api.production.list()).find((l) => l.lotId)!;
    const { user } = renderWithApp(<ShiftLogsPage />);
    await screen.findAllByTestId('yield-cell');
    await user.click(screen.getByRole('radio', { name: 'Last 7 days' }));
    await user.selectOptions(screen.getByLabelText('Machine'), lotLog.machineId);
    const cell = await screen.findByText(lotLog.lotNo!);
    await user.click(cell);
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('Stock movements')).toBeInTheDocument();
    expect(within(dlg).getByRole('link', { name: new RegExp(lotLog.lotNo!) })).toHaveAttribute('href', `/production/lots/${lotLog.lotId}`);
    expect(within(dlg).queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('S-24 lots', () => {
  it('TC-S24-01 lot list columns', async () => {
    loadFixture('production');
    renderWithApp(<LotsPage />);
    const table = await screen.findByRole('table');
    const cols = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim());
    expect(cols).toEqual(['Lot no.', 'Item', 'Grade', 'Kg', 'Produced', 'Machine', 'QC', 'Zone', 'Remaining']);
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1);
  });

  it('TC-S24-03 lot detail: origin link, QC history newest first, movements', async () => {
    seedBales();
    const log = await api.production.submit(STANDARD);
    const { asRole } = await import('@/test/helpers');
    asRole('QC');
    await api.quality.decide(log.lotId!, 'HOLD', 'Moisture high');
    await api.quality.decide(log.lotId!, 'PASS', 'Re-test ok');
    renderWithApp(`/production/lots/${log.lotId}`, { role: 'PH' });
    expect(await screen.findByRole('heading', { name: /PLX\/LOT\/26-27\/0001/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Wash Line 2/ })).toHaveAttribute('href', `/production/shift-logs/${log.id}`);
    const items = within(screen.getByTestId('qc-history')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Pass');
    expect(items[1]).toHaveTextContent('Hold');
    expect(within(screen.getByTestId('lot-movements')).getAllByRole('row').length).toBeGreaterThan(1);
  });
});

describe('S-25 line status board', () => {
  it('TC-S25-01 one tile per PLX machine, grouped under stage headings', async () => {
    renderWithApp(<LineBoardPage />);
    const machines = await api.machines.list();
    await screen.findByTestId('tile-PLX-HW-02');
    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(machines.length);
    expect(within(screen.getByRole('region', { name: /Hot Wash/ })).getByTestId('tile-PLX-HW-02')).toBeInTheDocument();
  });

  it('TC-S25-02 tile classes differ by status; Not logged when no current log', async () => {
    await api.machines.update('PLX-HW-01', { status: 'IDLE' });
    await api.machines.update('PLX-GR-01', { status: 'BREAKDOWN' });
    renderWithApp(<LineBoardPage />);
    const run = await screen.findByTestId('tile-PLX-HW-02');
    const idle = screen.getByTestId('tile-PLX-HW-01');
    const bd = screen.getByTestId('tile-PLX-GR-01');
    expect(new Set([run.className, idle.className, bd.className]).size).toBe(3);
    expect(run).toHaveAttribute('data-status', 'RUNNING');
    expect(idle).toHaveAttribute('data-status', 'IDLE');
    expect(bd).toHaveAttribute('data-status', 'BREAKDOWN');
    expect(run).toHaveTextContent('Not logged');
  });

  it('TC-S25-03 clicking a tile opens its latest shift log', async () => {
    loadFixture('production');
    const latest = (await api.production.list({ machineId: 'PLX-HW-02' }))[0];
    const { user } = renderWithApp('/production/board', { role: 'PH' });
    await user.click(await screen.findByTestId('tile-PLX-HW-02'));
    expect(await screen.findByTestId('shift-log-detail')).toHaveAttribute('data-log', latest.id);
  });

  it('TC-S25-04 the tile updates live when a log is submitted', async () => {
    seedBales();
    renderWithApp(<LineBoardPage />);
    const tile = await screen.findByTestId('tile-PLX-HW-02');
    expect(tile).toHaveTextContent('Not logged');
    await api.production.submit(STANDARD);
    await waitFor(() => expect(screen.getByTestId('tile-PLX-HW-02')).toHaveTextContent('82.7%'));
    expect(screen.getByTestId('tile-PLX-HW-02')).toHaveTextContent('10,250 kg');
  });
});
