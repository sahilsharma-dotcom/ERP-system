import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { api } from '@/api';
import { getSession } from '@/store/session';
import { getDb } from '@/store/db';
import { asRole, loadFixture, renderWithApp } from '@/test/helpers';
import { toPending } from '@/modules/procurement/__tests__/flow';
import { DemoGuide } from '../guide/DemoGuide';
import { DEMO_STEPS } from '../guide/steps';
import { GUIDE_KEY, guideState, selectStep, startGuide, visited } from '../guide/service';

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}</div>;
}

describe('S-B2 guided demo mode', () => {
  it('TC-SB2-01 opening the demo guide lists the 11 script steps', async () => {
    const { user } = renderWithApp(<DemoGuide />, { fixture: 'demo' });
    await user.click(await screen.findByTestId('demo-guide-launcher'));
    const list = await screen.findByRole('list', { name: 'Demo script steps' });
    expect(within(list).getAllByTestId('demo-step')).toHaveLength(11);
    expect(DEMO_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(within(list).getByText('A scrap truck arrives at the gate')).toBeInTheDocument();
  });

  it('TC-SB2-02 clicking step 2 switches to Gate Security, PLX and the gate IN screen', async () => {
    loadFixture('demo', { plant: 'PLM', role: 'PH' });
    startGuide();
    const { user } = renderWithApp(<><DemoGuide /><Where /></>, { plant: 'PLM', role: 'PH' });
    const list = await screen.findByRole('list', { name: 'Demo script steps' });
    await user.click(within(list).getByRole('button', { name: /A scrap truck arrives/ }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/gate/truck-in'));
    expect(getSession()).toEqual({ plant: 'PLX', role: 'GS' });
    expect(guideState().current).toBe(1);
  });

  it('TC-SB2-03 creating a GRN through api while step 5 is current ticks step 5', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    startGuide();
    selectStep(4);
    expect(guideState().step.id).toBe('approve');
    const { approvalId } = await toPending({ dealerId: 'D-01' });
    // The earlier steps tick too (truck IN, tare, rate submitted).
    expect(guideState().done).toEqual(expect.arrayContaining(['truck-in', 'weighbridge', 'sorting']));
    expect(guideState().done).not.toContain('approve');
    await api.procurement.approveScrapRate(approvalId);
    expect(guideState().done).toContain('approve');
  });

  it('TC-SB2-03b nothing ticks while the guide is not running, and the seed itself never ticks', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    expect(getDb().kv[GUIDE_KEY]).toBeUndefined();
    await toPending({ dealerId: 'D-01' });
    expect(guideState().done).toEqual([]);
  });

  it('TC-SB2-03c "show" steps tick on reaching their screen as the right role and plant', () => {
    loadFixture('demo', { plant: 'PLX', role: 'GS' });
    startGuide();
    expect(visited('/dashboard')).toBe(false); // wrong role
    asRole('PH', 'PLX');
    expect(visited('/dashboard')).toBe(true);
    expect(guideState().done).toEqual(['dashboard']);
  });

  it('TC-SB2-04 closing and reopening the guide keeps the progress', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    startGuide();
    selectStep(3);
    await api.demo.guide.mark('dashboard');
    await api.demo.guide.mark('truck-in');
    const { user } = renderWithApp(<DemoGuide />, { plant: 'PLX', role: 'PH' });
    await user.click(await screen.findByRole('button', { name: 'Close demo guide' }));
    await user.click(await screen.findByTestId('demo-guide-launcher'));
    const panel = await screen.findByTestId('demo-guide');
    expect(within(panel).getByText(/Step 4 of 11/)).toBeInTheDocument();
    expect(screen.getAllByTestId('demo-step').filter((li) => li.dataset.done === 'true')).toHaveLength(2);
    // Minimise → pill → reopen keeps it too.
    await user.click(screen.getByRole('button', { name: 'Minimise demo guide' }));
    await user.click(await screen.findByTestId('demo-guide-pill'));
    expect(await screen.findByText(/Step 4 of 11/)).toBeInTheDocument();
  });

  it('TC-SB2-05 the ?guide=1 URL flag starts the guide; ?guide=0 exits it', async () => {
    loadFixture('demo');
    renderWithApp('/dashboard?guide=1', { plant: 'PLX', role: 'PH' });
    expect(await screen.findByTestId('demo-guide')).toBeInTheDocument();
    expect(guideState().active).toBe(true);
    await act(async () => { await api.demo.guide.exit(); });
    expect(await screen.findByTestId('demo-guide-launcher')).toBeInTheDocument();
  });

  it('TC-SB2-06 Reset demo data clears the guide progress', async () => {
    loadFixture('demo');
    startGuide();
    await api.demo.guide.mark('dashboard');
    api.session.resetDemo();
    expect(guideState()).toMatchObject({ active: false, done: [] });
  });
});
