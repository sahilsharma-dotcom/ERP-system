import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProviders } from '@/app/AppProviders';
import { transact } from '@/store/db';
import { postStockMovement } from '@/lib/stock';
import { istAt } from '@/lib/time';
import { StockLedgerPage } from '../pages/StockLedgerPage';

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}</div>;
}

function renderLedger(path = '/inventory/ledger/PET_BALES') {
  const user = userEvent.setup();
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/inventory/ledger/:itemId" element={<StockLedgerPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  return { user };
}

const mv = (qty: number, refType: 'GRN' | 'SHIFT_LOG' | 'ZT', refId: string, refNo: string, date: string, zone = 'BALE_YARD', gradeId = 'CLEAR') =>
  postStockMovement({ itemId: 'PET_BALES', gradeId, zoneId: `PLX-${zone}`, qty, uom: 'kg', refType, refId, refNo, at: istAt(date, 10).toISOString() });

beforeEach(() =>
  transact(() => {
    mv(1000, 'GRN', 'grn_1', 'PLX/GRN/26-27/0001', '2026-12-10');
    mv(-400, 'SHIFT_LOG', 'sl_1', 'SL-0001', '2026-12-11');
    mv(200, 'ZT', 'zt_1', 'PLX/ZT/26-27/0001', '2026-12-12', 'WIP');
    mv(500, 'GRN', 'grn_2', 'PLX/GRN/26-27/0002', '2026-12-13', 'BALE_YARD', 'GREEN');
  }),
);

const balances = () => screen.getAllByTestId('ledger-balance').map((c) => c.textContent);

describe('S-41 Item stock ledger screen', () => {
  it('TC-S41-01 shows running balances with in / out columns', async () => {
    renderLedger();
    await screen.findAllByTestId('ledger-balance');
    expect(balances()).toEqual(['1,000', '600', '800', '1,300']);
    expect(within(screen.getByTestId('ledger-closing')).getByText('1,300')).toBeInTheDocument();
  });

  it('TC-S41-02 clicking a document number navigates to that document', async () => {
    const { user } = renderLedger();
    await user.click(await screen.findByRole('link', { name: 'PLX/GRN/26-27/0001' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/procurement/grns/grn_1');
  });

  it('TC-S41-02b shift log and transfer links', async () => {
    renderLedger();
    expect(await screen.findByRole('link', { name: 'SL-0001' })).toHaveAttribute('href', '/production/shift-logs/sl_1');
    expect(screen.getByRole('link', { name: 'PLX/ZT/26-27/0001' })).toHaveAttribute('href', '/inventory/transfers/zt_1');
  });

  it('TC-S41-03 date range shows opening and closing', async () => {
    const { user } = renderLedger();
    await screen.findAllByTestId('ledger-balance');
    await user.type(screen.getByLabelText('From date'), '2026-12-11');
    await user.type(screen.getByLabelText('To date'), '2026-12-12');
    await screen.findByText(/as of 11-Dec-2026/);
    expect(within(screen.getByTestId('ledger-opening')).getByText('1,000')).toBeInTheDocument();
    expect(balances()).toEqual(['600', '800']);
    expect(within(screen.getByTestId('ledger-closing')).getByText('800')).toBeInTheDocument();
  });

  it('TC-S41-04 filter by zone and grade recalculates balances', async () => {
    const { user } = renderLedger();
    await screen.findAllByTestId('ledger-balance');
    await user.selectOptions(screen.getByLabelText('Zone'), 'PLX-BALE_YARD');
    await screen.findByText('PLX/GRN/26-27/0002');
    expect(balances()).toEqual(['1,000', '600', '1,100']);
    await user.selectOptions(screen.getByLabelText('Grade'), 'CLEAR');
    expect(await screen.findAllByTestId('ledger-balance')).toHaveLength(2);
    expect(balances()).toEqual(['1,000', '600']);
  });
});
