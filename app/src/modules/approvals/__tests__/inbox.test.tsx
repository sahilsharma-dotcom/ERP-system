import { screen, within, waitFor } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp } from '@/test/helpers';
import { ValidationError } from '@/lib/errors';
import { registerApprovalType, __unregisterApprovalType } from '../approval.registry';
import { registerDemoApprovalType } from '../demoType';
import { ApprovalsInboxPage } from '../ApprovalsInboxPage';
import { ApprovalsBell } from '../ApprovalsBell';
import type { RoleCode } from '@/types';

const onApprove = vi.fn();
const onReject = vi.fn();
const rateApprove = vi.fn();

beforeEach(() => {
  onApprove.mockReset();
  onReject.mockReset();
  rateApprove.mockReset();
  registerDemoApprovalType({ onApprove, onReject });
  registerApprovalType({
    type: 'TC_SCRAP_RATE',
    title: 'Scrap rate',
    tabLabel: 'Scrap Rate',
    renderDetail: (item, { setFinalValues, readOnly }) => (
      <label>
        Final rate
        <input aria-label="Final rate" disabled={readOnly} defaultValue={String((item.originalValues as { rate: number }).rate)}
          onChange={(e) => setFinalValues({ rate: Number(e.target.value) })} />
      </label>
    ),
    onApprove: rateApprove,
    onReject: () => {},
  });
});
afterEach(() => {
  __unregisterApprovalType('DEMO');
  __unregisterApprovalType('TC_SCRAP_RATE');
});

const tick = (mins: number) => vi.setSystemTime(new Date(Date.now() + mins * 60000));

/** 2 DEMO + 1 scrap-rate item. Created 3 h, 2 h and 1 h before "now". */
async function seed(raisedBy: RoleCode = 'PO') {
  tick(-180);
  const a = await api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId: 'r1', refNo: 'DOC-1', title: 'First demo', raisedBy, keyValue: 1000, keyValueKind: 'INR' });
  tick(60);
  const b = await api.approvals.create({ type: 'TC_SCRAP_RATE', refType: 'SR', refId: 'r2', refNo: 'SR-2', title: 'Rate for SR-2', raisedBy, keyValue: 32, keyValueKind: 'INR', originalValues: { rate: 32 } });
  tick(60);
  const c = await api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId: 'r3', refNo: 'DOC-3', title: 'Third demo', raisedBy, keyValue: '12,250 kg', keyValueKind: 'TEXT' });
  tick(60);
  return { a, b, c };
}

const page = () => (
  <>
    <ApprovalsBell />
    <ApprovalsInboxPage />
  </>
);

describe('S-90 approvals inbox', () => {
  it('TC-S90-05 tabs show counts per type and the bell shows the total', async () => {
    await seed();
    renderWithApp(page());
    const tabs = await screen.findByRole('tablist', { name: 'Approval types' });
    await waitFor(() => expect(within(tabs).getByRole('tab', { name: /All/ })).toHaveTextContent('3'));
    expect(within(tabs).getByRole('tab', { name: /Demo approval/ })).toHaveTextContent('2');
    expect(within(tabs).getByRole('tab', { name: /Scrap Rate/ })).toHaveTextContent('1');
    await waitFor(() => expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '3'));
  });

  it('TC-S90-05 a tab filters the list', async () => {
    await seed();
    const { user } = renderWithApp(page());
    await user.click(await screen.findByRole('tab', { name: /Scrap Rate/ }));
    await waitFor(() => expect(screen.getAllByTestId('approval-row')).toHaveLength(1));
    expect(screen.getByTestId('approval-row')).toHaveTextContent('Rate for SR-2');
  });

  it('TC-S90-06 list shows title, raised by, raised at, key value and age, oldest first', async () => {
    await seed();
    renderWithApp(page());
    await waitFor(() => expect(screen.getAllByTestId('approval-row')).toHaveLength(3));
    const rows = screen.getAllByTestId('approval-row');
    expect(rows.map((r) => within(r).getByTestId('approval-title').textContent)).toEqual(['First demo', 'Rate for SR-2', 'Third demo']);
    expect(rows[0]).toHaveTextContent('Purchase Officer');
    expect(rows[0]).toHaveTextContent('23-Dec-2026 07:00');
    expect(rows[0]).toHaveTextContent('₹1,000.00');
    expect(within(rows[0]).getByTestId('approval-age')).toHaveTextContent('3 h');
    expect(rows[2]).toHaveTextContent('12,250 kg');
    expect(within(rows[2]).getByTestId('approval-age')).toHaveTextContent('1 h');
  });

  it('TC-S90-07 selecting an item renders that type\'s renderDetail', async () => {
    await seed();
    const { user } = renderWithApp(page());
    await user.click((await screen.findAllByTestId('approval-row'))[2]);
    const detail = screen.getByTestId('approval-detail');
    expect(detail).toHaveTextContent('Demo detail for r3');
    expect(detail).toHaveTextContent('Third demo');
  });

  it('TC-S90-08 / TC-S90-14 approve calls onApprove once and the bell decrements without a reload', async () => {
    await seed();
    const { user } = renderWithApp(page());
    await waitFor(() => expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '3'));
    await user.click((await screen.findAllByTestId('approval-row'))[0]);
    await user.click(within(screen.getByTestId('approval-detail')).getByRole('button', { name: /^Approve/ }));
    await waitFor(() => expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '2'));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('approval-row')).toHaveLength(2);
  });

  it('TC-S90-09 when onApprove throws the error is shown and the item stays pending', async () => {
    onApprove.mockImplementation(() => { throw new ValidationError('Downstream failed'); });
    await seed();
    const { user } = renderWithApp(page());
    await user.click((await screen.findAllByTestId('approval-row'))[0]);
    await user.click(within(screen.getByTestId('approval-detail')).getByRole('button', { name: /^Approve/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Downstream failed');
    expect(screen.getAllByTestId('approval-row')).toHaveLength(3);
    expect(screen.getByTestId('approvals-bell')).toHaveAttribute('data-count', '3');
  });

  it('TC-S90-10 rejecting needs a reason', async () => {
    const { a } = await seed();
    const { user } = renderWithApp(page());
    await user.click((await screen.findAllByTestId('approval-row'))[0]);
    await user.click(within(screen.getByTestId('approval-detail')).getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Confirm rejection' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Reason/), 'Rate too high');
    await user.click(confirm);
    await waitFor(() => expect(screen.getAllByTestId('approval-row')).toHaveLength(2));
    expect(onReject).toHaveBeenCalledTimes(1);
    const r = await api.approvals.get(a.id);
    expect(r.status).toBe('REJECTED');
    expect(r.reason).toBe('Rate too high');
  });

  it('TC-S90-08 approve with edited final values shows a before/after diff and stores them', async () => {
    const { b } = await seed();
    const { user } = renderWithApp(page());
    await user.click((await screen.findAllByTestId('approval-row'))[1]);
    const detail = screen.getByTestId('approval-detail');
    const input = within(detail).getByLabelText('Final rate');
    await user.clear(input);
    await user.type(input, '30');
    const diff = await within(detail).findByTestId('value-diff');
    expect(diff).toHaveTextContent('Rate');
    expect(diff).toHaveTextContent('32');
    expect(diff).toHaveTextContent('30');
    await user.click(within(detail).getByRole('button', { name: /Approve with changes/ }));
    await waitFor(async () => expect((await api.approvals.get(b.id)).status).toBe('APPROVED'));
    expect((await api.approvals.get(b.id)).finalValues).toEqual({ rate: 30 });
    expect(rateApprove).toHaveBeenCalledWith(expect.objectContaining({ id: b.id }), { finalValues: { rate: 30 } });
  });

  it('TC-S90-13 as SD the inbox shows only items SD raised, read-only', async () => {
    await seed('PO');
    await api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId: 'sd1', title: 'Raised by sales', raisedBy: 'SD', keyValue: 5 });
    renderWithApp(page(), { role: 'SD' });
    await waitFor(() => expect(screen.getAllByTestId('approval-row')).toHaveLength(1));
    expect(screen.getByTestId('approval-row')).toHaveTextContent('Raised by sales');
    const detail = screen.getByTestId('approval-detail');
    expect(detail).toHaveTextContent(/read-only/i);
    expect(within(detail).queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows an empty state when nothing is pending', async () => {
    renderWithApp(page());
    expect(await screen.findByText(/All caught up/)).toBeInTheDocument();
  });
});
