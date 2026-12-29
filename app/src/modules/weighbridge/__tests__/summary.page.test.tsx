import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { visibleNav } from '@/app/nav.registry';
import { formatDate } from '@/lib/format';
import { today } from '@/lib/time';
import { search } from '@/modules/search/service';
import { asRole } from '@/test/helpers';
import { renderRoutes } from '@/modules/procurement/__tests__/render';
import { WeighbridgeSummaryPage } from '../pages/WeighbridgeSummaryPage';

const ROUTES = { '/weighbridge/summary': WeighbridgeSummaryPage };

async function weigh(vehicleNo: string, purpose: 'SALES_DISPATCH' | 'RM_INWARD' | 'OTHER', first: number, second: number) {
  asRole('WB');
  const s = await api.weighbridge.start({ vehicleNo, purpose, firstWeight: first, ...(purpose === 'OTHER' && { partyName: 'Rawat Stone Crusher', fee: 150 }) });
  await api.weighbridge.recordSecond(s.id, second);
  return s;
}

describe('MP-15 weighbridge summary page', () => {
  it('TC-MP15-04 shows trucks and net MT per purpose per day and drills down to the slips', async () => {
    await weigh('UK06AB1234', 'SALES_DISPATCH', 7100, 21350);
    await weigh('UK06AB5678', 'RM_INWARD', 18000, 6000);
    await weigh('UK06AB9999', 'RM_INWARD', 15000, 5000);
    const { user } = renderRoutes('/weighbridge/summary', ROUTES, { role: 'PH' });
    const d = formatDate(today());
    const cell = await screen.findByRole('button', { name: `RM inward on ${d}: 2 trucks, 22.00 MT` });
    expect(screen.getByRole('button', { name: `Sales dispatch on ${d}: 1 truck, 14.25 MT` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `All purposes on ${d}: 3 trucks, 36.25 MT` })).toBeInTheDocument();
    expect(screen.getByTestId('wb-sum-in')).toHaveTextContent('22.00 MT');
    expect(screen.getByTestId('wb-sum-out')).toHaveTextContent('14.25 MT');
    await user.click(cell);
    const list = within(await screen.findByRole('region', { name: 'Weigh slips' }));
    expect(await list.findByText('UK06AB5678')).toBeInTheDocument();
    expect(list.getByText('UK06AB9999')).toBeInTheDocument();
    expect(list.queryByText('UK06AB1234')).toBeNull();
  });

  it('TC-MP15-05 an empty range shows an empty state, and the summary is in the Plant Head nav only', async () => {
    renderRoutes('/weighbridge/summary', ROUTES, { role: 'PH' });
    expect(await screen.findByText('No weigh slips in this range')).toBeInTheDocument();
    expect(screen.getByTestId('wb-sum-trucks')).toHaveTextContent('0');
    expect(visibleNav({ plant: 'PLX', role: 'PH' }).map((n) => n.path)).toContain('/weighbridge/summary');
    expect(visibleNav({ plant: 'PLX', role: 'GS' }).map((n) => n.path)).not.toContain('/weighbridge/summary');
  });
});

describe('MP-15 global search finds weigh slips', () => {
  it('TC-MP15-06 by slip no and by vehicle no, linking to the slip', async () => {
    const s = await weigh('UK07CD4321', 'OTHER', 16000, 6000);
    asRole('WB');
    const byNo = search('WBS 0001').groups.find((g) => g.id === 'weighSlips')!;
    expect(byNo.hits[0]).toMatchObject({ title: s.slipNo, path: `/weighbridge/slips/${s.id}/print` });
    const byVehicle = search('uk07 cd 4321').groups.find((g) => g.id === 'weighSlips')!;
    expect(byVehicle.hits[0].title).toBe('PLX/WBS/26-27/0001');
    expect(byVehicle.hits[0].subtitle).toContain('UK07CD4321');
  });

  it('TC-MP15-07 slips stay in their plant and are hidden from roles without the register', async () => {
    await weigh('UK07CD4321', 'OTHER', 16000, 6000);
    asRole('PH', 'PLM');
    expect(search('UK07CD4321').groups.find((g) => g.id === 'weighSlips')).toBeUndefined();
    asRole('QC', 'PLX');
    expect(search('UK07CD4321').groups.find((g) => g.id === 'weighSlips')).toBeUndefined();
  });
});
