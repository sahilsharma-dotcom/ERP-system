import { api } from '@/api';
import { registerApprovalType, listApprovalTypes, __unregisterApprovalType } from '../approval.registry';
import { registerDemoApprovalType } from '../demoType';
import { AlreadyDecidedError, UnknownApprovalTypeError } from '../service';
import { DuplicateRegistrationError, ForbiddenError, ValidationError } from '@/lib/errors';
import { asRole } from '@/test/helpers';

const onApprove = vi.fn();
const onReject = vi.fn();

beforeEach(() => {
  onApprove.mockReset();
  onReject.mockReset();
  registerDemoApprovalType({ onApprove, onReject });
});
afterEach(() => __unregisterApprovalType('DEMO'));

const createDemo = (refId = 'r1') => api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId, raisedBy: 'PO', keyValue: 1000, keyValueKind: 'INR' });

describe('approvals core (S-90 framework)', () => {
  it('TC-S90-01 a registered type is listed', () => {
    expect(listApprovalTypes().map((t) => t.type)).toContain('DEMO');
  });
  it('TC-S90-02 registering DEMO twice throws', () => {
    expect(() => registerApprovalType({ type: 'DEMO', title: 'x', renderDetail: () => null, onApprove() {}, onReject() {} })).toThrow(DuplicateRegistrationError);
  });
  it('TC-S90-03 create makes a PENDING item and the count goes up', async () => {
    const before = await api.approvals.pendingCount();
    const item = await createDemo();
    expect(item.status).toBe('PENDING');
    expect(item.plant).toBe('PLX');
    expect(await api.approvals.pendingCount()).toBe(before + 1);
  });
  it('TC-S90-04 an unregistered type throws', async () => {
    await expect(api.approvals.create({ type: 'NOPE', refType: 'x', refId: 'y', keyValue: 0 })).rejects.toBeInstanceOf(UnknownApprovalTypeError);
  });
  it('TC-S90-08 approve calls onApprove once and records the decision', async () => {
    const item = await createDemo();
    const done = await api.approvals.approve(item.id);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(done.status).toBe('APPROVED');
    expect(done.decidedBy).toBe('PH');
    expect(done.decidedAt).toBe(new Date().toISOString());
  });
  it('TC-S90-09 if onApprove throws the item stays PENDING', async () => {
    onApprove.mockImplementation(() => { throw new ValidationError('downstream failed'); });
    const item = await createDemo();
    await expect(api.approvals.approve(item.id)).rejects.toMatchObject({ message: 'downstream failed' });
    expect((await api.approvals.get(item.id)).status).toBe('PENDING');
    expect(await api.approvals.pendingCount()).toBe(1);
  });
  it('TC-S90-10 reject needs a reason', async () => {
    const item = await createDemo();
    await expect(api.approvals.reject(item.id, '  ')).rejects.toBeInstanceOf(ValidationError);
    const r = await api.approvals.reject(item.id, 'Too high');
    expect(r.status).toBe('REJECTED');
    expect(r.reason).toBe('Too high');
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledWith(expect.objectContaining({ id: item.id }), 'Too high');
  });
  it('TC-S90-11 approving an already-decided item throws', async () => {
    const item = await createDemo();
    await api.approvals.approve(item.id);
    await expect(api.approvals.approve(item.id)).rejects.toBeInstanceOf(AlreadyDecidedError);
  });
  it('TC-S90-12 only the Plant Head can act', async () => {
    const item = await createDemo();
    asRole('SD');
    await expect(api.approvals.approve(item.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(api.approvals.reject(item.id, 'x')).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('TC-S90-13 (api) non-PH roles see only the items they raised', async () => {
    await createDemo('a');
    await api.approvals.create({ type: 'DEMO', refType: 'DEMO_DOC', refId: 'b', raisedBy: 'SD', keyValue: 5 });
    asRole('SD');
    const mine = await api.approvals.list({ status: 'PENDING' });
    expect(mine.map((a) => a.refId)).toEqual(['b']);
  });
  it('TC-S91-03 pending items are not in the history; list is oldest first', async () => {
    const a = await createDemo('a');
    vi.setSystemTime(new Date(Date.now() + 60000));
    await createDemo('b');
    await api.approvals.reject(a.id, 'no');
    expect((await api.approvals.history()).map((x) => x.refId)).toEqual(['a']);
    expect((await api.approvals.list()).map((x) => x.refId)).toEqual(['a', 'b']);
  });
});
