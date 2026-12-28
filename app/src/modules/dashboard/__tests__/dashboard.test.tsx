import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithApp, loadFixture, asRole } from '@/test/helpers';
import { api } from '@/api';
import { transact } from '@/store';
import { getDb } from '@/store/db';
import { formatNumber } from '@/lib/format';
import type { ApprovalItem, DowntimeRow, GatePass, ShiftCode, ShiftLog, WasteLine } from '@/types';
import { DashboardPage } from '../DashboardPage';
import { __resetPeriodChoice } from '../widgets/period';
import * as svc from '../service';

let seq = 0;
function addLog(p: { machineId: string; stage: string; inKg: number; outKg: number; date?: string; shift?: ShiftCode; waste?: WasteLine[]; downtime?: DowntimeRow[]; supervisor?: string }) {
  seq += 1;
  const log: ShiftLog = {
    id: `t-sl-${seq}`, plant: p.machineId.slice(0, 3) as 'PLX', date: p.date ?? '2026-12-23', shift: p.shift ?? 'A', machineId: p.machineId, stage: p.stage,
    input: { itemId: 'PET_BALES', zoneId: 'PLX-WIP', kg: p.inKg }, output: { itemId: 'PET_FLAKES', kg: p.outKg }, waste: p.waste ?? [], downtime: p.downtime ?? [],
    yieldPct: Math.round((p.outKg / p.inKg) * 10000) / 100, unaccountedKg: 0, supervisor: p.supervisor ?? 'Vikram Rawat', seeded: true, createdAt: new Date().toISOString(),
  };
  transact((db) => { db.shiftLogs[log.id] = log; });
  return log;
}

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}{l.search}</div>;
}

const renderDash = (opts: Parameters<typeof renderWithApp>[1] = {}) =>
  renderWithApp(
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    opts,
  );

const radio = (name: string) => screen.getAllByRole('radio', { name })[0];
const tile = (label: string) => screen.getAllByTestId('kpi-tile').find((t) => within(t).queryByText(label))!;

beforeEach(() => {
  __resetPeriodChoice();
  seq = 0;
});
afterEach(() => vi.restoreAllMocks());

/** Today: 100 t in → 80 t out (80.0%). Yesterday: 100 t in → 82 t out (82.0%). */
function todayVsYesterday() {
  for (const [date, out] of [['2026-12-23', 80_000], ['2026-12-22', 82_000]] as const) {
    addLog({ machineId: 'PLX-BO-01', stage: 'BALE_OPENING', inKg: 100_000, outKg: 99_000, date });
    addLog({ machineId: 'PLX-FS-01', stage: 'FIBRE_SPINNING', inKg: 90_000, outKg: out, date });
  }
}

describe('S-50 KPI tiles', () => {
  it('TC-S50-01 five KPI tiles for PH with the production fixture', async () => {
    renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-kpis');
    await waitFor(() => expect(within(w).getAllByTestId('kpi-tile')).toHaveLength(5));
    for (const l of ['Input processed', 'Output', 'Overall yield', 'Process loss', 'Scrap generated']) expect(within(w).getByText(l)).toBeInTheDocument();
  });

  it('TC-S50-02 yield 80.0% vs target 83% is amber and shows the target', async () => {
    transact((db) => { db.kv['dashboard:targets:PLX'] = { yieldPct: 83 }; });
    todayVsYesterday();
    renderDash();
    await waitFor(() => expect(tile('Overall yield')).toHaveTextContent('80.0%'));
    expect(tile('Overall yield')).toHaveAttribute('data-state', 'amber');
    expect(tile('Overall yield')).toHaveTextContent('Target 83%');
  });

  it('TC-S50-02 boundary: 3.1 pts under target is red', async () => {
    transact((db) => { db.kv['dashboard:targets:PLX'] = { yieldPct: 83.1 }; });
    todayVsYesterday();
    renderDash();
    await waitFor(() => expect(tile('Overall yield')).toHaveAttribute('data-state', 'red'));
  });

  it('TC-S50-03 toggling Current shift / Today / MTD changes the values', async () => {
    const { user } = renderDash({ fixture: 'production' });
    await screen.findByTestId('kpi-fallback'); // nothing logged today yet → MTD
    const mtd = svc.kpiSummary('MTD').current;
    await waitFor(() => expect(tile('Input processed')).toHaveTextContent(`${formatNumber(mtd.inputMt, 2)} MT`));
    expect(tile('Overall yield')).toHaveTextContent(`${mtd.yieldPct!.toFixed(1)}%`);
    await user.click(radio('Current shift'));
    await waitFor(() => expect(tile('Input processed')).toHaveTextContent('—'));
    expect(radio('Current shift')).toHaveAttribute('aria-checked', 'true');
    await user.click(radio('Today'));
    await waitFor(() => expect(tile('Overall yield')).toHaveTextContent('—'));
    await user.click(radio('Month to date'));
    await waitFor(() => expect(tile('Scrap generated')).toHaveTextContent(`${formatNumber(mtd.scrapMt, 2)} MT`));
  });

  it('TC-S50-04 yield 80.0% vs 82.0% yesterday shows −2.0 pts in red; process loss up is red, down is green', async () => {
    todayVsYesterday();
    renderDash();
    await waitFor(() => expect(tile('Overall yield')).toHaveTextContent('80.0%'));
    const d = within(tile('Overall yield')).getByTestId('kpi-delta');
    expect(d).toHaveTextContent('−2.0 pts');
    expect(d).toHaveTextContent('vs yesterday');
    expect(d).toHaveAttribute('data-tone', 'bad');
    // Process loss: today 20.0%, yesterday 18.0% → +2.0 pts, red.
    const pl = within(tile('Process loss')).getByTestId('kpi-delta');
    expect(pl).toHaveTextContent('+2.0 pts');
    expect(pl).toHaveAttribute('data-tone', 'bad');
  });

  it('TC-S50-04 a process-loss decrease is green', async () => {
    for (const [date, out] of [['2026-12-23', 84_000], ['2026-12-22', 82_000]] as const) {
      addLog({ machineId: 'PLX-BO-01', stage: 'BALE_OPENING', inKg: 100_000, outKg: 99_000, date });
      addLog({ machineId: 'PLX-FS-01', stage: 'FIBRE_SPINNING', inKg: 90_000, outKg: out, date });
    }
    renderDash();
    await waitFor(() => expect(within(tile('Process loss')).getByTestId('kpi-delta')).toHaveAttribute('data-tone', 'ok'));
    expect(within(tile('Process loss')).getByTestId('kpi-delta')).toHaveTextContent('−2.0 pts');
  });

  it('TC-S50-05 the tiles update without a reload when a shift log is posted', async () => {
    const { user } = renderDash({ fixture: 'production' });
    await screen.findByTestId('widget-kpis');
    await user.click(radio('Today'));
    await waitFor(() => expect(tile('Input processed')).toHaveTextContent('—'));
    await act(async () => {
      await api.production.submit({
        date: '2026-12-23', shift: 'A', machineId: 'PLX-BO-01', input: { itemId: 'PET_BALES', gradeId: 'CLEAR', kg: 12_000 },
        output: { itemId: 'PET_OPENED', kg: 11_800 }, waste: [{ type: 'SELLABLE', itemId: 'SCRAP_REJECTS', kg: 150 }, { type: 'DISPOSAL', kg: 50 }], downtime: [],
      });
    });
    await waitFor(() => expect(tile('Input processed')).toHaveTextContent('12.00 MT'));
    expect(tile('Scrap generated')).toHaveTextContent('0.15 MT');
  });

  it('TC-S50-06 Plant B uses its first and final stages (Mixing / Baling)', async () => {
    loadFixture('laminators');
    renderDash({ plant: 'PLM', role: 'PH' });
    const w = await screen.findByTestId('widget-kpis');
    await waitFor(() => expect(w).toHaveTextContent('Mixing input → Baling output'));
    const mtd = svc.kpiSummary('MTD');
    expect(mtd.firstStage).toBe('Mixing');
    expect(mtd.finalStages).toEqual(['Baling']);
    const mixIn = Object.values(getDb().shiftLogs).filter((l) => l.plant === 'PLM' && l.stage === 'MIXING' && l.date >= '2026-12-01').reduce((s, l) => s + l.input.kg, 0);
    await waitFor(() => expect(tile('Input processed')).toHaveTextContent(`${formatNumber(Math.round(mixIn / 10) / 100, 2)} MT`));
  });
});

describe('S-51 yield chain', () => {
  it('TC-S51-01 one bar per stage in process order with its MT; the worst stage is highlighted', async () => {
    renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-chain');
    await waitFor(() => expect(within(w).getAllByTestId('chain-stage').length).toBeGreaterThan(1));
    const bars = within(w).getAllByTestId('chain-stage');
    expect(bars.map((b) => b.getAttribute('data-stage'))).toEqual(['INPUT', 'BALE_OPENING', 'SORTING', 'GRINDING', 'HOT_WASH', 'DRYING', 'FIBRE_SPINNING+EXTRUSION']);
    for (const b of bars) expect(b.getAttribute('aria-label')).toMatch(/[\d,.]+ MT$/);
    const worst = bars.filter((b) => b.hasAttribute('data-worst'));
    expect(worst.map((b) => b.getAttribute('data-stage'))).toEqual(['HOT_WASH']);
    expect(within(worst[0]).getByText('Biggest gap')).toBeInTheDocument();
  });

  it('TC-S51-04 changing the period toggle recalculates the chain (shared with S-50)', async () => {
    const { user } = renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-chain');
    await waitFor(() => expect(within(w).getAllByTestId('chain-stage')).toHaveLength(7));
    await user.click(within(screen.getByTestId('widget-kpis')).getByRole('radio', { name: 'Current shift' }));
    await waitFor(() => expect(within(w).getByText('No production in this period')).toBeInTheDocument());
    expect(within(w).getByRole('radio', { name: 'Current shift' })).toHaveAttribute('aria-checked', 'true');
    addLog({ machineId: 'PLX-HW-02', stage: 'HOT_WASH', inKg: 12_400, outKg: 10_250 });
    await waitFor(() => expect(within(w).getAllByTestId('chain-stage').find((b) => b.dataset.stage === 'HOT_WASH')).toHaveAccessibleName('Hot Wash: 10.25 MT'));
  });

  it('TC-S51-05 clicking Hot Wash opens the shift logs filtered to that stage and period', async () => {
    const { user } = renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-chain');
    await waitFor(() => expect(within(w).getAllByTestId('chain-stage')).toHaveLength(7));
    await user.click(within(w).getAllByTestId('chain-stage').find((b) => b.dataset.stage === 'HOT_WASH')!);
    expect(screen.getByTestId('where')).toHaveTextContent('/production/shift-logs?stage=HOT_WASH&from=2026-12-01&to=2026-12-23');
  });

  it('TC-S51-06 a stage with no logs shows "No data" and the rest still render', async () => {
    addLog({ machineId: 'PLX-BO-01', stage: 'BALE_OPENING', inKg: 10_000, outKg: 9_800 });
    addLog({ machineId: 'PLX-HW-01', stage: 'HOT_WASH', inKg: 9_000, outKg: 7_700 });
    renderDash();
    const w = await screen.findByTestId('widget-chain');
    await waitFor(() => expect(within(w).getAllByTestId('chain-stage')).toHaveLength(7));
    const by = (k: string) => within(w).getAllByTestId('chain-stage').find((b) => b.dataset.stage === k)!;
    expect(by('SORTING')).toHaveTextContent('No data');
    expect(by('HOT_WASH')).toHaveTextContent('85.6%');
  });
});

describe('S-52 yield trend', () => {
  it('TC-S52-02 shows the stage dropdown, the lines and a dashed target line', async () => {
    renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-trend');
    const sel = await within(w).findByLabelText('Stage');
    expect(sel).toHaveValue('HOT_WASH');
    expect(within(w).getAllByTestId('trend-legend').map((b) => b.textContent)).toEqual(['Wash Line 1', 'Wash Line 2']);
    await waitFor(() => expect(w.querySelectorAll('.recharts-line')).toHaveLength(2));
    const ref = w.querySelector('.recharts-reference-line line');
    expect(ref).not.toBeNull();
    expect(ref!.getAttribute('stroke-dasharray')).toBeTruthy();
  });

  it('TC-S52-02 switching the stage shows one line per machine of that stage', async () => {
    const { user } = renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-trend');
    await user.selectOptions(await within(w).findByLabelText('Stage'), 'FIBRE_SPINNING');
    await waitFor(() => expect(within(w).getAllByTestId('trend-legend')).toHaveLength(3));
  });

  it('TC-S52-03 clicking a legend item hides the series; clicking again shows it', async () => {
    const { user } = renderDash({ fixture: 'production' });
    const w = await screen.findByTestId('widget-trend');
    const item = (await within(w).findAllByTestId('trend-legend'))[1];
    await waitFor(() => expect(w.querySelectorAll('.recharts-line')).toHaveLength(2));
    await user.click(item);
    expect(item).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(w.querySelectorAll('.recharts-line')).toHaveLength(1));
    await user.click(item);
    expect(item).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(w.querySelectorAll('.recharts-line')).toHaveLength(2));
  });
});

describe('S-53 line-wise table', () => {
  function fourLogs() {
    addLog({ machineId: 'PLX-HW-02', stage: 'HOT_WASH', inKg: 12_400, outKg: 10_250, downtime: [{ minutes: 30, reason: 'Screen choke' }, { minutes: 15, reason: 'Power cut' }] });
    addLog({ machineId: 'PLX-HW-01', stage: 'HOT_WASH', inKg: 12_000, outKg: 10_300 });
    addLog({ machineId: 'PLX-DR-01', stage: 'DRYING', inKg: 10_000, outKg: 9_850 });
    addLog({ machineId: 'PLX-BO-01', stage: 'BALE_OPENING', inKg: 16_000, outKg: 15_700, supervisor: 'Deepak Negi' });
  }

  it('TC-S53-01 columns and rows for 4 logged machines', async () => {
    fourLogs();
    renderDash();
    const w = await screen.findByTestId('widget-lines');
    const headers = await within(w).findAllByRole('columnheader');
    expect(headers.map((h) => h.textContent?.trim())).toEqual(['Machine', 'Stage', 'Input', 'Output', 'Yield %', 'Target', 'Gap', 'Downtime', 'Supervisor']);
    await waitFor(() => expect(within(w).getByText('4 / 14 logged')).toBeInTheDocument());
    const first = within(w).getAllByRole('row')[1];
    expect(first).toHaveTextContent('Wash Line 2');
    expect(first).toHaveTextContent('82.7%');
    expect(first).toHaveTextContent('−2.3 pts');
  });

  it('TC-S53-03 a machine with no log this shift shows "Not logged" after the logged rows', async () => {
    fourLogs();
    renderDash();
    const w = await screen.findByTestId('widget-lines');
    await waitFor(() => expect(within(w).getAllByText('Not logged')).toHaveLength(10));
    const rows = within(w).getAllByRole('row').slice(1);
    const firstNotLogged = rows.findIndex((r) => within(r).queryByText('Not logged'));
    expect(firstNotLogged).toBe(4);
    expect(rows.slice(4).every((r) => within(r).queryByText('Not logged'))).toBe(true);
  });

  it('TC-S53-04 the downtime column is the sum of the S-22 rows of the log', async () => {
    fourLogs();
    renderDash();
    const w = await screen.findByTestId('widget-lines');
    await waitFor(() => expect(within(w).getAllByRole('row')[1]).toHaveTextContent('45 min'));
  });
});

describe('S-54 side panels', () => {
  function approvals(n: number) {
    transact((db) => {
      for (let i = 0; i < n; i++) {
        const a: ApprovalItem = {
          id: `ap-${i}`, plant: 'PLX', type: 'DEMO', title: `Request ${i + 1}`, refType: 'TEST', refId: `r-${i}`, refNo: `REF-${i + 1}`, raisedBy: 'PO',
          raisedAt: new Date(Date.parse('2026-12-23T04:00:00Z') - (n - i) * 3600_000).toISOString(), keyValue: 1000 * (i + 1), keyValueKind: 'INR', status: 'PENDING',
        };
        db.approvals[a.id] = a;
      }
    });
  }

  it('TC-S54-01 7 pending approvals: count 7, the 5 oldest; clicking opens the detail', async () => {
    approvals(7);
    const { user } = renderDash();
    const p = await screen.findByTestId('panel-approvals');
    await waitFor(() => expect(within(p).getByTestId('panel-approvals-count')).toHaveTextContent('7'));
    const rows = within(p).getAllByTestId('panel-approval');
    expect(rows.map((r) => within(r).getByText(/^Request/).textContent)).toEqual(['Request 1', 'Request 2', 'Request 3', 'Request 4', 'Request 5']);
    await user.click(rows[0]);
    expect(screen.getByTestId('where')).toHaveTextContent('/approvals?id=ap-0');
  });

  it('TC-S54-02 3 trucks inside: "3 inside" and the oldest with its vehicle no. and time', async () => {
    const at = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();
    transact((db) => {
      const gp = (id: string, vehicleNo: string, mins: number): GatePass => ({ id, plant: 'PLX', passNo: `PLX/GPI/${id}`, type: 'INWARD', status: 'INSIDE', vehicleNo, inAt: at(mins), createdAt: at(mins) });
      db.gatePasses.g1 = gp('g1', 'UK06AB1234', 190);
      db.gatePasses.g2 = gp('g2', 'UK04CD5678', 45);
      db.gatePasses.g3 = gp('g3', 'UP25EF9012', 20);
      db.gatePasses.g4 = { ...gp('g4', 'UK07ZZ0001', 400), status: 'CLOSED' };
    });
    renderDash();
    const p = await screen.findByTestId('panel-trucks');
    await waitFor(() => expect(within(p).getByTestId('panel-trucks-count')).toHaveTextContent('3 inside'));
    const oldest = within(p).getByTestId('panel-trucks-oldest');
    expect(oldest).toHaveTextContent('UK06AB1234');
    expect(oldest).toHaveTextContent('3 h 10 min');
  });

  it('TC-S54-02 boundary: no gate passes at all counts as zero', async () => {
    renderDash();
    const p = await screen.findByTestId('panel-trucks');
    await waitFor(() => expect(within(p).getByTestId('panel-trucks-count')).toHaveTextContent('0 inside'));
  });

  it('TC-S54-03 low stock shows the top 3 from api.inventory.lowStock({ limit: 3 })', async () => {
    const spy = vi.spyOn(api.inventory, 'lowStock');
    renderDash({ fixture: 'production' });
    const p = await screen.findByTestId('panel-lowstock');
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ limit: 3 }));
    const expected = (await api.inventory.lowStock({ limit: 3 })).map((r) => r.label);
    await waitFor(() => expect(within(p).queryAllByTestId('panel-lowstock-row').map((r) => within(r).getByText(/./, { selector: 'span.block.truncate' }).textContent)).toEqual(expected));
    expect(expected.length).toBeLessThanOrEqual(3);
  });

  it('TC-S54-04 dispatches due today = 2; clicking opens the dispatch plan', async () => {
    const sales = api.sales as unknown as Record<string, unknown>;
    sales.dispatchesDueToday = async () => 2;
    try {
      const { user } = renderDash();
      const p = await screen.findByTestId('panel-dispatch');
      await waitFor(() => expect(within(p).getByTestId('panel-dispatch-count')).toHaveTextContent('2'));
      await user.click(within(p).getByTestId('panel-dispatch-open'));
      expect(screen.getByTestId('where')).toHaveTextContent('/sales/dispatch');
    } finally {
      delete sales.dispatchesDueToday;
    }
  });

  it('TC-S54-05 without the dispatch api the panel shows "Coming soon" and no error', async () => {
    renderDash();
    const p = await screen.findByTestId('panel-dispatch');
    expect(within(p).getByText(/Coming soon/)).toBeInTheDocument();
    expect(within(p).queryByRole('alert')).toBeNull();
  });

  it('TC-S54-06 one panel failing shows its own empty/error state; the other panels still render', async () => {
    vi.spyOn(api.inventory, 'lowStock').mockRejectedValue(new Error('boom'));
    approvals(2);
    renderDash();
    const p = await screen.findByTestId('panel-lowstock');
    await waitFor(() => expect(within(p).getByText("Couldn't load this right now.")).toBeInTheDocument());
    await waitFor(() => expect(within(screen.getByTestId('panel-approvals')).getByTestId('panel-approvals-count')).toHaveTextContent('2'));
    expect(screen.getByTestId('panel-trucks')).toBeInTheDocument();
    expect(screen.getByTestId('panel-qc')).toBeInTheDocument();
    expect(screen.getByTestId('panel-dispatch')).toBeInTheDocument();
    expect(screen.getByTestId('page-dashboard')).toBeInTheDocument();
  });
});

describe('S-55 downtime reasons', () => {
  it('TC-S55-02 filtering by Hot Wash shows only Hot Wash machines’ downtime', async () => {
    addLog({ machineId: 'PLX-HW-02', stage: 'HOT_WASH', inKg: 1000, outKg: 800, date: '2026-12-22', downtime: [{ minutes: 60, reason: 'Screen choke' }] });
    addLog({ machineId: 'PLX-HW-01', stage: 'HOT_WASH', inKg: 1000, outKg: 850, date: '2026-12-21', downtime: [{ minutes: 30, reason: 'Screen choke' }, { minutes: 20, reason: 'Power cut' }] });
    addLog({ machineId: 'PLX-DR-01', stage: 'DRYING', inKg: 1000, outKg: 980, date: '2026-12-20', downtime: [{ minutes: 120, reason: 'Mechanical breakdown' }] });
    addLog({ machineId: 'PLX-HW-01', stage: 'HOT_WASH', inKg: 1000, outKg: 850, date: '2026-12-10', downtime: [{ minutes: 200, reason: 'Changeover' }] });
    const { user } = renderDash();
    const w = await screen.findByTestId('widget-downtime');
    const rows = () => within(within(w).getByTestId('downtime-table')).getAllByRole('row').slice(1).map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent));
    await waitFor(() => expect(rows()).toEqual([['Mechanical breakdown', '120', '1'], ['Screen choke', '90', '2'], ['Power cut', '20', '1']]));
    await user.selectOptions(within(w).getByLabelText('Stage'), 'HOT_WASH');
    await waitFor(() => expect(rows()).toEqual([['Screen choke', '90', '2'], ['Power cut', '20', '1']]));
    expect(w.querySelectorAll('.recharts-bar-rectangle').length).toBe(2);
  });
});

describe('Role awareness', () => {
  it('a Shift Supervisor sees the line table and downtime, not the PH KPIs or approvals', async () => {
    asRole('SS');
    renderDash({ role: 'SS' });
    expect(await screen.findByTestId('widget-lines')).toBeInTheDocument();
    expect(screen.getByTestId('widget-downtime')).toBeInTheDocument();
    expect(screen.queryByTestId('widget-kpis')).toBeNull();
    expect(screen.queryByTestId('panel-approvals')).toBeNull();
  });
});
