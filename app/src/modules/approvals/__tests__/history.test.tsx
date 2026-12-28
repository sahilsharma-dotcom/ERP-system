import { screen, within, waitFor } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp } from '@/test/helpers';
import { __unregisterApprovalType } from '../approval.registry';
import { registerDemoApprovalType } from '../demoType';
import { ApprovalHistoryPage } from '../ApprovalHistoryPage';

beforeEach(() => registerDemoApprovalType());
afterEach(() => __unregisterApprovalType('DEMO'));

async function seedDecisions() {
  const mk = (refId: string, refNo: string) =>
    api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId, refNo, title: `Demo ${refNo}`, raisedBy: 'PO', keyValue: 100, keyValueKind: 'INR', originalValues: { rate: 32 } });
  const a = await mk('a', 'DOC-A');
  const b = await mk('b', 'DOC-B');
  const c = await mk('c', 'DOC-C');
  await mk('d', 'DOC-D'); // stays pending
  await api.approvals.approve(a.id);
  vi.setSystemTime(new Date(Date.now() + 60000));
  await api.approvals.approve(b.id, { finalValues: { rate: 30.5 } });
  vi.setSystemTime(new Date(Date.now() + 60000));
  await api.approvals.reject(c.id, 'Rate too high');
}

const rowFor = (refNo: string) => screen.getAllByTestId('history-row').find((r) => r.textContent?.includes(refNo))!;

describe('S-91 approval history', () => {
  it('TC-S91-01 approved, modified and rejected rows with values, reason and decider', async () => {
    await seedDecisions();
    renderWithApp(<ApprovalHistoryPage />);
    await waitFor(() => expect(screen.getAllByTestId('history-row')).toHaveLength(3));
    const a = rowFor('DOC-A');
    expect(a).toHaveTextContent('Demo approval');
    expect(a).toHaveTextContent('Approved');
    expect(within(a).queryByTestId('value-diff')).not.toBeInTheDocument();
    expect(a).toHaveTextContent('Plant Head');
    expect(a).toHaveTextContent('23-Dec-2026 10:00');

    const b = rowFor('DOC-B');
    expect(b).toHaveTextContent('Modified & approved');
    const diff = within(b).getByTestId('value-diff');
    expect(diff).toHaveTextContent('32');
    expect(diff).toHaveTextContent('30.5');

    const c = rowFor('DOC-C');
    expect(c).toHaveTextContent('Rejected');
    expect(c).toHaveTextContent('Rate too high');
    expect(c).toHaveTextContent('23-Dec-2026 10:02');
    expect(screen.queryByText('DOC-D')).not.toBeInTheDocument();
  });

  it('TC-S91-02 filter decision = Rejected leaves 1 row', async () => {
    await seedDecisions();
    const { user } = renderWithApp(<ApprovalHistoryPage />);
    await waitFor(() => expect(screen.getAllByTestId('history-row')).toHaveLength(3));
    await user.selectOptions(screen.getByLabelText('Decision'), 'REJECTED');
    await waitFor(() => expect(screen.getAllByTestId('history-row')).toHaveLength(1));
    expect(screen.getByTestId('history-row')).toHaveTextContent('DOC-C');
    await user.selectOptions(screen.getByLabelText('Decision'), '');
    await user.selectOptions(screen.getByLabelText('Type'), 'DEMO');
    await waitFor(() => expect(screen.getAllByTestId('history-row')).toHaveLength(3));
  });

  it('TC-S91-02 date filter', async () => {
    await seedDecisions();
    const { user } = renderWithApp(<ApprovalHistoryPage />);
    await waitFor(() => expect(screen.getAllByTestId('history-row')).toHaveLength(3));
    await user.type(screen.getByLabelText('From'), '2026-12-24');
    await waitFor(() => expect(screen.queryAllByTestId('history-row')).toHaveLength(0));
  });
});
