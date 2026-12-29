import { screen, within } from '@testing-library/react';
import { api } from '@/api';
import { renderWithApp } from '@/test/helpers';
import { registerDemoApprovalType } from '@/modules/approvals/demoType';
import { __unregisterApprovalType } from '@/modules/approvals/approval.registry';
import { quietMorningSummary } from '@/modules/tasks/__tests__/quiet';

beforeEach(() => quietMorningSummary());

beforeEach(() => registerDemoApprovalType());
afterEach(() => __unregisterApprovalType('DEMO'));

const raiseAndAge = async (hours: number) => {
  await api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId: 'r1', refNo: 'DOC-1', raisedBy: 'PO', keyValue: 1000, keyValueKind: 'INR' });
  vi.setSystemTime(new Date(Date.now() + hours * 3600_000));
};

describe('Automations page (ticket 16)', () => {
  it('TC-MP16-20 lists every rule with its switch, last run and fire count; "Run automations now" fills log and outbox', async () => {
    const { user } = renderWithApp('/automations');
    const row = await screen.findByTestId('rule-approval.reminder');
    expect(within(row).getByText('Approval reminders')).toBeInTheDocument();
    expect(within(row).getByRole('switch')).toBeChecked();
    // The sweep runs on login: last run is stamped, nothing to remind yet.
    await vi.waitFor(() => expect(within(row).getByTestId('rule-last-run')).not.toHaveTextContent('Never'));
    expect(within(row).getByTestId('rule-fire-count')).toHaveTextContent('0');

    await raiseAndAge(5);
    await user.click(screen.getByRole('button', { name: /run automations now/i }));
    await vi.waitFor(() => expect(within(row).getByTestId('rule-fire-count')).toHaveTextContent('1'));

    await user.click(screen.getByRole('tab', { name: /log/i }));
    expect(await screen.findByText(/Reminded the Plant Head/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /outbox/i }));
    const msg = await screen.findByTestId('outbox-message');
    expect(within(msg).getByText(/DOC-1/)).toBeInTheDocument();
    expect(within(msg).getByText('Demo: WhatsApp not sent')).toBeInTheDocument();
  });

  it('TC-MP16-21 the Plant Head switches a rule off and edits its thresholds', async () => {
    const { user } = renderWithApp('/automations');
    const row = await screen.findByTestId('rule-approval.reminder');
    await user.click(within(row).getByRole('switch'));
    await vi.waitFor(async () => expect((await api.automations.rules()).find((r) => r.id === 'approval.reminder')!.enabled).toBe(false));
    const input = within(row).getByLabelText('Remind after');
    await user.clear(input);
    await user.type(input, '2');
    await user.tab();
    await vi.waitFor(async () => expect((await api.automations.rules()).find((r) => r.id === 'approval.reminder')!.settings[0].value).toBe(2));
  });

  it('TC-MP16-22 other roles see the rules and log read-only', async () => {
    renderWithApp('/automations', { role: 'PO' });
    const row = await screen.findByTestId('rule-approval.reminder');
    expect(within(row).getByRole('switch')).toBeDisabled();
  });

  it('TC-MP16-23 the bell shows reminder alerts and the dashboard flags overdue approvals', async () => {
    await raiseAndAge(25);
    await api.automations.run();
    renderWithApp('/');
    expect(await screen.findByTestId('automation-alerts')).toHaveAttribute('data-count', '1');
    const panel = await screen.findByTestId('panel-overdue-approvals');
    expect(within(panel).getByText(/DOC-1/)).toBeInTheDocument();
    expect(within(panel).getByText(/Overdue ·/)).toBeInTheDocument();
  });
});
