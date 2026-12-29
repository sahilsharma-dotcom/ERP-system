import { api } from '@/api';
import { emit } from '@/lib/events';
import { getDb, transact } from '@/store/db';
import { loadFixture, loadFreshStart } from '@/data/fixtures';
import { setSession } from '@/store/session';
import { registerDemoApprovalType } from '@/modules/approvals/demoType';
import { __unregisterApprovalType } from '@/modules/approvals/approval.registry';
import { registerAutomationRule, __unregisterAutomationRule, onEvent } from '../rule.registry';
import { DuplicateRegistrationError } from '@/lib/errors';
import { quietMorningSummary } from '@/modules/tasks/__tests__/quiet';

beforeEach(() => quietMorningSummary());

const T = new Date('2026-12-23T12:00:00+05:30');

afterEach(() => {
  for (const id of ['test.event', 'test.failingEvent', 'test.failingSchedule', 'test.period']) __unregisterAutomationRule(id);
});

describe('automations engine (ticket 16)', () => {
  it('TC-MP16-10 rules register like approval types; the same id twice throws', () => {
    registerAutomationRule({ id: 'test.period', title: 'P', description: 'd', trigger: { kind: 'schedule', run() {} } });
    expect(() => registerAutomationRule({ id: 'test.period', title: 'P', description: 'd', trigger: { kind: 'schedule', run() {} } }))
      .toThrow(DuplicateRegistrationError);
  });

  it('TC-MP16-11 a firing is keyed by rule + subject + period: a new period acts again', async () => {
    registerAutomationRule({
      id: 'test.period', title: 'Daily', description: 'd',
      trigger: { kind: 'schedule', run: (ctx) => void ctx.fire({ key: `daily:${ctx.now.toISOString().slice(0, 10)}`, message: 'did it' }) },
    });
    await api.automations.run(T);
    await api.automations.run(new Date(T.getTime() + 3600_000));
    await api.automations.run(new Date(T.getTime() + 86400_000));
    expect((await api.automations.log({ ruleId: 'test.period' })).map((e) => e.key)).toEqual(['daily:2026-12-24', 'daily:2026-12-23']);
  });

  it('TC-MP16-12 an event rule runs inside the triggering transaction and its writes commit with the save', async () => {
    registerAutomationRule({
      id: 'test.event', title: 'On bill', description: 'd',
      trigger: onEvent('bill.created', (ctx, p) => void ctx.fire({ key: `bill:${p.billId}`, message: 'saw bill', subjectId: p.billId, act: () => transact((db) => { db.kv['test.saw'] = p.billId; }) })),
    });
    transact((db) => {
      db.kv['user.save'] = 'yes';
      emit('bill.created', { billId: 'b1' });
    });
    expect(await api.automations.log()).toEqual([expect.objectContaining({ ruleId: 'test.event', subjectId: 'b1', status: 'DONE' })]);
    expect(getDb().kv['test.saw']).toBe('b1');
  });

  it('TC-MP16-13 a failing event rule logs the failure, undoes its own writes and never blocks the save', async () => {
    registerAutomationRule({
      id: 'test.failingEvent', title: 'Broken', description: 'd',
      trigger: onEvent('bill.created', (ctx, p) => void ctx.fire({ key: `bill:${p.billId}`, message: 'tried', act: () => transact((db) => { db.kv['half.written'] = 1; throw new Error('boom'); }) })),
    });
    expect(() => transact((db) => {
      db.kv['user.save'] = 'yes';
      emit('bill.created', { billId: 'b2' });
    })).not.toThrow();
    expect(await api.automations.log()).toEqual([expect.objectContaining({ ruleId: 'test.failingEvent', status: 'FAILED', error: 'boom' })]);
    expect(getDb().kv['user.save']).toBe('yes');
    expect(getDb().kv['half.written']).toBeUndefined();
  });

  it('TC-MP16-14 a rule whose body throws is logged as failed and the sweep carries on', async () => {
    registerDemoApprovalType();
    try {
      registerAutomationRule({ id: 'test.failingSchedule', title: 'Broken sweep', description: 'd', trigger: { kind: 'schedule', run() { throw new Error('bad rule'); } } });
      const ap = await api.approvals.create({ type: 'DEMO', refType: 'X', refId: 'x', keyValue: 1, raisedBy: 'PO' });
      const later = new Date(new Date(ap.raisedAt).getTime() + 5 * 3600_000);
      expect(await api.automations.run(later)).toMatchObject({ fired: 1, failed: 1 });
      expect(await api.automations.run(later)).toMatchObject({ fired: 0, failed: 0 });
      expect(await api.automations.log({ status: 'FAILED' })).toEqual([expect.objectContaining({ ruleId: 'test.failingSchedule', error: 'bad rule' })]);
    } finally {
      __unregisterApprovalType('DEMO');
    }
  });

  it('TC-MP16-15 a switched-off event rule does nothing', async () => {
    registerAutomationRule({
      id: 'test.event', title: 'On bill', description: 'd',
      trigger: onEvent('bill.created', (ctx, p) => void ctx.fire({ key: `bill:${p.billId}`, message: 'saw bill' })),
    });
    await api.automations.updateRule('test.event', { enabled: false });
    transact(() => emit('bill.created', { billId: 'b3' }));
    expect(await api.automations.log()).toHaveLength(0);
  });

  it('TC-MP16-16 Fresh start clears the automation log and outbox but keeps rule switches and settings', async () => {
    loadFixture('demo');
    setSession({ plant: 'PLX', role: 'PH' });
    await api.automations.updateRule('approval.reminder', { settings: { reminderHours: 2 } });
    await api.automations.run(new Date(Date.now() + 48 * 3600_000));
    expect((await api.automations.log()).length).toBeGreaterThan(0);
    expect((await api.automations.outbox()).length).toBeGreaterThan(0);
    await api.automations.updateRule('approval.reminder', { enabled: false });

    loadFreshStart();
    setSession({ plant: 'PLX', role: 'PH' });
    expect(await api.automations.log()).toHaveLength(0);
    expect(await api.automations.outbox()).toHaveLength(0);
    const rule = (await api.automations.rules()).find((r) => r.id === 'approval.reminder')!;
    expect(rule.enabled).toBe(false);
    expect(rule.settings.find((s) => s.key === 'reminderHours')!.value).toBe(2);
    expect(rule.lastRunAt).toBeUndefined();
    expect(rule.fireCount).toBe(0);
  });

  it('TC-MP16-17 tolerates a persisted db from before automations existed', async () => {
    transact((db) => {
      delete (db as Partial<typeof db>).automationLog;
      delete (db as Partial<typeof db>).outbox;
    });
    expect(await api.automations.log()).toEqual([]);
    expect(await api.automations.outbox()).toEqual([]);
    registerDemoApprovalType();
    try {
      await api.approvals.create({ type: 'DEMO', refType: 'X', refId: 'x', keyValue: 1, raisedBy: 'PO' });
      expect((await api.automations.run(new Date(Date.now() + 5 * 3600_000))).fired).toBe(1);
    } finally {
      __unregisterApprovalType('DEMO');
    }
  });
});
