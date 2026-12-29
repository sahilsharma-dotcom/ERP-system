import { api } from '@/api';
import { registerDemoApprovalType } from '@/modules/approvals/demoType';
import { __unregisterApprovalType } from '@/modules/approvals/approval.registry';
import { asRole } from '@/test/helpers';
import { quietMorningSummary } from '@/modules/tasks/__tests__/quiet';

beforeEach(() => quietMorningSummary());

const T0 = new Date('2026-12-23T10:00:00+05:30');
const at = (hours: number) => new Date(T0.getTime() + hours * 3600_000);

beforeEach(() => registerDemoApprovalType());
afterEach(() => __unregisterApprovalType('DEMO'));

const raise = (refId = 'r1') =>
  api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId, refNo: `DOC-${refId}`, raisedBy: 'PO', keyValue: 1000, keyValueKind: 'INR' });

describe('automations: approval reminder (ticket 16)', () => {
  it('TC-MP16-01 an approval pending over 4 hours sends the Plant Head a reminder in the bell and the outbox', async () => {
    const item = await raise();
    await api.automations.run(at(3));
    expect(await api.automations.outbox()).toHaveLength(0);

    await api.automations.run(at(4.5));
    const outbox = await api.automations.outbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ ruleId: 'approval.reminder', to: 'PH' });
    expect(outbox[0].body).toContain('DOC-r1');
    const log = await api.automations.log();
    expect(log).toEqual([expect.objectContaining({ ruleId: 'approval.reminder', subjectId: item.id, status: 'DONE' })]);
    const alerts = await api.automations.alerts();
    expect(alerts.unread).toBe(1);
    expect(alerts.items[0].link).toBe('/approvals');
  });

  it('TC-MP16-02 running the sweep twice acts once', async () => {
    await raise();
    const first = await api.automations.run(at(5));
    const second = await api.automations.run(at(5.1));
    expect(first.fired).toBe(1);
    expect(second.fired).toBe(0);
    expect(await api.automations.outbox()).toHaveLength(1);
    expect(await api.automations.log()).toHaveLength(1);
  });

  it('TC-MP16-03 a switched-off rule does nothing', async () => {
    await raise();
    await api.automations.updateRule('approval.reminder', { enabled: false });
    expect((await api.automations.run(at(30))).fired).toBe(0);
    expect(await api.automations.log()).toHaveLength(0);
    expect(await api.automations.outbox()).toHaveLength(0);
    expect(await api.automations.overdueApprovals(at(30))).toHaveLength(0);
    const rule = (await api.automations.rules()).find((r) => r.id === 'approval.reminder')!;
    expect(rule.enabled).toBe(false);
    expect((await api.masters.settings()).automations?.enabled?.['approval.reminder']).toBe(false);
  });

  it('TC-MP16-04 over 24 hours the approval is flagged overdue (logged once); decided approvals never are', async () => {
    const a = await raise('a');
    const b = await raise('b');
    await api.approvals.approve(b.id);
    expect(await api.automations.overdueApprovals(at(23))).toHaveLength(0);
    await api.automations.run(at(25));
    await api.automations.run(at(26));
    expect((await api.automations.overdueApprovals(at(25))).map((x) => x.id)).toEqual([a.id]);
    const log = await api.automations.log();
    expect(log.filter((e) => e.key.startsWith('overdue:'))).toHaveLength(1);
    expect(log.every((e) => e.subjectId === a.id)).toBe(true);
  });

  it('TC-MP16-05 both thresholds are editable', async () => {
    await raise();
    await api.automations.updateRule('approval.reminder', { settings: { reminderHours: 1, overdueHours: 2 } });
    await api.automations.run(at(1.5));
    expect(await api.automations.outbox()).toHaveLength(1);
    expect(await api.automations.overdueApprovals(at(1.5))).toHaveLength(0);
    expect(await api.automations.overdueApprovals(at(2.5))).toHaveLength(1);
    const rule = (await api.automations.rules()).find((r) => r.id === 'approval.reminder')!;
    expect(rule.settings.map((s) => [s.key, s.value])).toEqual([['reminderHours', 1], ['overdueHours', 2]]);
    await expect(api.automations.updateRule('approval.reminder', { settings: { reminderHours: 0 } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('TC-MP16-06 only the Plant Head changes switches and settings', async () => {
    asRole('PO');
    await expect(api.automations.updateRule('approval.reminder', { enabled: false })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('TC-MP16-07 the rules list shows last run and fire count', async () => {
    await raise('a');
    await raise('b');
    let rule = (await api.automations.rules()).find((r) => r.id === 'approval.reminder')!;
    expect(rule).toMatchObject({ title: 'Approval reminders', trigger: 'schedule', enabled: true, fireCount: 0 });
    expect(rule.lastRunAt).toBeUndefined();
    await api.automations.run(at(5));
    rule = (await api.automations.rules()).find((r) => r.id === 'approval.reminder')!;
    expect(rule.fireCount).toBe(2);
    expect(rule.lastRunAt).toBe(at(5).toISOString());
  });

  it('TC-MP16-08 reading the bell clears the unread count; other roles get no Plant Head alerts', async () => {
    await raise();
    await api.automations.run(at(5));
    await api.automations.markAlertsRead(at(6));
    expect((await api.automations.alerts()).unread).toBe(0);
    asRole('PO');
    expect((await api.automations.alerts()).items).toHaveLength(0);
  });

  it('TC-MP16-09 the sweep is per plant', async () => {
    await raise();
    asRole('PH', 'PLM');
    await api.automations.run(at(5));
    expect(await api.automations.outbox()).toHaveLength(0);
    asRole('PH', 'PLX');
    expect(await api.automations.outbox()).toHaveLength(0);
  });
});
