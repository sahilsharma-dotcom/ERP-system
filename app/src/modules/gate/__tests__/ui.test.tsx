import type { ComponentType } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProviders } from '@/app/AppProviders';
import { asRole, loadFixture } from '@/test/helpers';
import { setSession } from '@/store/session';
import { getDb, newId, transact } from '@/store/db';
import { addDays, today } from '@/lib/time';
import type { RoleCode } from '@/types';
import { GateDashboardPage } from '../pages/GateDashboardPage';
import { MarkOutPage } from '../pages/MarkOutPage';
import { ReturnablesPage } from '../pages/ReturnablesPage';
import { ReturnableDetailPage } from '../pages/ReturnableDetailPage';
import { NewReturnablePage } from '../pages/NewReturnablePage';
import { GateRegisterPage } from '../pages/GateRegisterPage';
import * as s from '../service';
import { addApprovedPass, addOutward, addPass, addScrapReceipt, yesterdayAt } from './builders';

function Probe() {
  const l = useLocation();
  return <div data-testid="location">{l.pathname}</div>;
}

const ROUTES: Record<string, ComponentType> = {
  '/gate': GateDashboardPage, '/gate/out/:id': MarkOutPage, '/gate/returnable': ReturnablesPage, '/gate/returnable/new': NewReturnablePage,
  '/gate/returnable/:id': ReturnableDetailPage, '/gate/register': GateRegisterPage,
};

function open(path: string, role: RoleCode = 'GS') {
  setSession({ plant: 'PLX', role });
  const user = userEvent.setup();
  const r = render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>{Object.entries(ROUTES).map(([p, C]) => <Route key={p} path={p} element={<C />} />)}<Route path="*" element={null} /></Routes>
        <Probe />
      </MemoryRouter>
    </AppProviders>,
  );
  return { ...r, user };
}

beforeEach(() => loadFixture('sales'));

describe('S-80 gate dashboard (C)', () => {
  it('TC-S80-02 three tabs with counts; Inside cards show the elapsed time', async () => {
    addScrapReceipt('AT_GATE', 'UK06AB1234', { inAt: new Date(Date.now() - 75 * 60000).toISOString() });
    addOutward();
    addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: 'UK06AB2222', outAt: new Date().toISOString() });
    const { user } = open('/gate');
    const inside = await screen.findByRole('list', { name: 'Inside' });
    expect(within(inside).getAllByTestId('gate-card')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: /Expected\s*0/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Inside\s*2/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Exited today\s*1/ })).toBeInTheDocument();
    expect(within(inside).getAllByTestId('elapsed')[0]).toHaveTextContent('1 h 15 min');
    await user.click(screen.getByRole('tab', { name: /Exited today/ }));
    expect(within(await screen.findByRole('list', { name: 'Exited today' })).getAllByTestId('gate-card')).toHaveLength(1);
  });

  it('TC-S80-03 a vehicle marked OUT yesterday is not under Exited today', async () => {
    addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: 'UK06AB1111', inAt: yesterdayAt(8), outAt: yesterdayAt(12) });
    const { user } = open('/gate');
    await user.click(await screen.findByRole('tab', { name: /Exited today/ }));
    expect(await screen.findByText('No exits yet today')).toBeInTheDocument();
    expect(screen.queryByText('UK06AB1111')).not.toBeInTheDocument();
  });

  it('TC-S80-04 search "1234" matches UK06AB1234 and UP25T1234', async () => {
    addScrapReceipt('AT_GATE', 'UK06AB1234');
    addOutward({ vehicleNo: 'UP25T1234' });
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK04ZZ9999' });
    const { user } = open('/gate');
    await screen.findByText('UK04ZZ9999');
    await user.type(screen.getByLabelText('Search vehicle no.'), '1234');
    await waitFor(() => expect(screen.queryByText('UK04ZZ9999')).not.toBeInTheDocument());
    const list = screen.getByRole('list', { name: 'Inside' });
    expect(within(list).getByText('UK06AB1234')).toBeInTheDocument();
    expect(within(list).getByText('UP25T1234')).toBeInTheDocument();
  });

  it('TC-S80-05 a card shows linked document numbers and the type badge', async () => {
    const { receipt } = addScrapReceipt('AT_GATE');
    const { dispatch } = addOutward();
    const sp = addApprovedPass('SCRAP', 'PENDING');
    const rt = addApprovedPass('RETURNABLE', 'APPROVED');
    open('/gate');
    const list = await screen.findByRole('list', { name: 'Inside' });
    const cards = within(list).getAllByTestId('gate-card');
    expect(cards).toHaveLength(4);
    const badges = cards.map((c) => within(c).getByTestId('type-badge').textContent?.trim()).sort();
    expect(badges).toEqual(['Inward', 'Outward', 'Returnable', 'Scrap']);
    expect(within(list).getByText(receipt.receiptNo)).toBeInTheDocument();
    expect(within(list).getByText(dispatch.dnNo)).toBeInTheDocument();
    expect(within(list).getByText(sp.passNo)).toBeInTheDocument();
    expect(within(list).getByText(rt.passNo)).toBeInTheDocument();
  });

  it('TC-S82-08b the dashboard shows the overdue returnable count', async () => {
    addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), -2), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }], outAt: yesterdayAt(9) });
    open('/gate');
    expect(await screen.findByTestId('overdue-returnable')).toHaveTextContent('1 returnable overdue');
    expect(s.summary().overdueReturnable).toBe(1);
  });
});

describe('S-81 mark OUT (C)', () => {
  it('TC-S81-06 a pass awaiting approval: the button is disabled with "Awaiting approval"', async () => {
    const gp = addApprovedPass('SCRAP', 'PENDING');
    open(`/gate/out/${gp.id}`);
    const btn = await screen.findByRole('button', { name: 'Awaiting approval' });
    expect(btn).toBeDisabled();
  });

  it('TC-S81-06b outward: typing the seal no. enables Mark OUT; marking OUT returns to the dashboard', async () => {
    const { pass } = addOutward({ invoice: true, eway: true });
    const { user } = open(`/gate/out/${pass.id}`);
    expect(await screen.findByRole('button', { name: 'Mark OUT' })).toBeDisabled();
    expect(screen.getByTestId('check-seal')).toHaveAttribute('data-done', 'false');
    await user.type(screen.getByLabelText('Seal no.'), 'sl-4471');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mark OUT' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Mark OUT' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/gate$/));
    expect(getDb().gatePasses[pass.id]).toMatchObject({ status: 'CLOSED', sealNo: 'SL-4471' });
  });

  it('TC-S81-01c inward scrap without tare: the checklist shows "Tare not weighed"', async () => {
    const { pass } = addScrapReceipt('UNLOADED');
    open(`/gate/out/${pass.id}`);
    expect(await screen.findByTestId('check-tareWeighed')).toHaveTextContent('Tare not weighed');
    expect(screen.getByRole('button', { name: 'Mark OUT' })).toBeDisabled();
  });
});

describe('S-82 returnable (C)', () => {
  it('TC-S82-08 an overdue pass row is red', async () => {
    const od = addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), -2), items: [{ desc: 'Die 600mm', qty: 1, returnedQty: 0 }], outAt: yesterdayAt(9) });
    addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), 4), items: [{ desc: 'Nip roller', qty: 2, returnedQty: 0 }], outAt: yesterdayAt(9) });
    open('/gate/returnable', 'SK');
    const row = (await screen.findByText(od.passNo)).closest('tr')!;
    expect(row.className).toMatch(/bg-bad-soft/);
    expect((screen.getByText('Nip roller ×2').closest('tr')!).className).not.toMatch(/bg-bad-soft/);
    expect(screen.getByTestId('stat-overdue')).toHaveTextContent('1');
  });

  it('TC-S82-01c the form creates a pass pending approval', async () => {
    const { user } = open('/gate/returnable/new', 'SK');
    await user.type(screen.getByLabelText(/^Party/), 'Shree Engineering Works, Rudrapur');
    await user.type(screen.getByLabelText('Item 1 description'), 'Die 600mm');
    await user.type(screen.getByLabelText('Item 1 mark'), 'D-17');
    await user.type(screen.getByLabelText(/^Purpose/), 'Repair');
    await user.click(screen.getByRole('button', { name: /Send for approval/ }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/gate\/returnable\/gp_/));
    const gp = Object.values(getDb().gatePasses).find((g) => g.type === 'RETURNABLE')!;
    expect(gp).toMatchObject({ passNo: 'PLX/GPR/26-27/0001', status: 'PENDING_APPROVAL' });
  });

  it('TC-S82-04c mark one item returned from the detail page → Partly returned', async () => {
    const gp = addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), 3), outAt: yesterdayAt(9),
      items: [{ desc: 'Die 600mm', qty: 1, returnedQty: 0 }, { desc: 'Nip roller', qty: 2, returnedQty: 0 }] });
    const { user } = open(`/gate/returnable/${gp.id}`, 'GS');
    await user.type(await screen.findByLabelText('Returned now: Die 600mm'), '1');
    await user.click(screen.getByRole('button', { name: 'Mark returned' }));
    await waitFor(() => expect(getDb().gatePasses[gp.id].status).toBe('PARTLY_RETURNED'));
  });
});

describe('S-83 register (C)', () => {
  it('TC-S83-01 the register columns', async () => {
    addOutward();
    open('/gate/register', 'PH');
    await screen.findAllByRole('row');
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent?.trim());
    expect(heads).toEqual(['Pass no.', 'Type', 'Date', 'Vehicle', 'Party', 'Linked doc', 'In', 'Out', 'Status', 'Approved by']);
  });

  it('TC-S83-02 filter type Returnable + "Overdue returnable" → only overdue returnable passes', async () => {
    const od = addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), -2), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }] });
    const ok = addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), 2), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }] });
    const { pass: outward } = addOutward();
    const { user } = open('/gate/register', 'PH');
    expect(await screen.findByText(outward.passNo)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Type'), 'RETURNABLE');
    await waitFor(() => expect(screen.queryByText(outward.passNo)).not.toBeInTheDocument());
    expect(screen.getByText(ok.passNo)).toBeInTheDocument();
    await user.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.queryByText(ok.passNo)).not.toBeInTheDocument());
    expect(screen.getByText(od.passNo)).toBeInTheDocument();
  });

  it('TC-S83-03 the linked doc opens the GRN / scrap receipt', async () => {
    const { pass, receipt } = addScrapReceipt('APPROVED', 'UK06AB1234', { tare: 6200 });
    const grnId = newId('grn');
    transact((db) => {
      db.grns[grnId] = { id: grnId, plant: 'PLX', grnNo: 'PLX/GRN/26-27/0099', poId: 'po_x', supplierId: 'D-01', zoneId: 'PLX-BALE_YARD', date: today(), lines: [], createdAt: new Date().toISOString() };
      db.scrapReceipts[receipt.id].grnId = grnId;
    });
    asRole('PH');
    open('/gate/register', 'PH');
    const link = await screen.findByRole('link', { name: /PLX\/GRN\/26-27\/0099/ });
    expect(link).toHaveAttribute('href', `/procurement/grn/${grnId}`);
    expect(pass.passNo).toBeTruthy();
  });
});
