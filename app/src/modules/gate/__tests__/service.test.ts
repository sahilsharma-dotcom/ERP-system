import { beforeEach, describe, expect, it } from 'vitest';
import { asRole, loadFixture } from '@/test/helpers';
import { getDb } from '@/store/db';
import { addDays, today } from '@/lib/time';
import { approve, reject } from '@/modules/approvals/service';
import { on } from '@/lib/events';
import * as s from '../service';
import { ExitBlockedError } from '../errors';
import { addApprovedPass, addOutward, addPass, addPo, addScrapReceipt, addSo, yesterdayAt } from './builders';

beforeEach(() => {
  loadFixture('sales');
});

describe('S-80 gate dashboard', () => {
  it('TC-S80-01 expected(today): open POs due today + dispatches planned today; tomorrow excluded', () => {
    addPo(today());
    addPo(today(), 'PARTLY_RECEIVED');
    addPo(addDays(today(), 1));
    addPo(today(), 'CLOSED');
    addSo(today());
    const list = s.expected(today());
    expect(list).toHaveLength(3);
    expect(list.filter((e) => e.kind === 'PO')).toHaveLength(2);
    expect(list.filter((e) => e.kind === 'DISPATCH')).toHaveLength(1);
  });

  it('TC-S80-01b a PO whose truck has already come in today is no longer expected', () => {
    const po = addPo(today());
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK06CA4417', refType: 'PO', refId: po.id });
    expect(s.expected(today())).toHaveLength(0);
  });

  it('TC-S80-03 a vehicle marked OUT yesterday is not in "Exited today"', () => {
    addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: 'UK06AB1111', inAt: yesterdayAt(9), outAt: yesterdayAt(11) });
    const today1 = addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: 'UK06AB2222', inAt: yesterdayAt(23), outAt: new Date().toISOString() });
    const b = s.board();
    expect(b.exited.map((c) => c.id)).toEqual([today1.id]);
  });

  it('TC-S80-04 search "1234" matches across tabs (partial vehicle no.)', () => {
    addScrapReceipt('AT_GATE', 'UK06AB1234');
    addOutward({ vehicleNo: 'UP25T1234' });
    addPass({ type: 'INWARD', status: 'INSIDE', vehicleNo: 'UK04ZZ9999' });
    addPass({ type: 'OUTWARD', status: 'CLOSED', vehicleNo: 'HR55K1234', outAt: new Date().toISOString() });
    const b = s.board('1234');
    expect(b.inside.map((c) => c.vehicleNo).sort()).toEqual(['UK06AB1234', 'UP25T1234']);
    expect(b.exited.map((c) => c.vehicleNo)).toEqual(['HR55K1234']);
  });

  it('TC-S80-05 a card carries the linked document numbers and the type', () => {
    const { pass, receipt } = addScrapReceipt('AT_GATE');
    const card = s.board().inside.find((c) => c.id === pass.id)!;
    expect(card.type).toBe('INWARD');
    expect(card.typeLabel).toBe('Inward');
    expect(card.docs.map((d) => d.no)).toContain(receipt.receiptNo);
  });

  it('TC-S80-06 summary() shape', () => {
    addScrapReceipt('AT_GATE', 'UK06AB1234', { inAt: new Date(Date.now() - 90 * 60000).toISOString() });
    addOutward();
    addPo(today());
    addPass({ type: 'INWARD', status: 'CLOSED', vehicleNo: 'UK06AB2222', outAt: new Date().toISOString() });
    addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), -1), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }], outAt: yesterdayAt(10) });
    const sum = s.summary();
    expect(sum).toEqual({ expected: 1, inside: 2, exitedToday: 1, oldestInside: { vehicle: 'UK06AB1234', minutes: 90 }, overdueReturnable: 1 });
  });

  it('TC-S80-06b summary() with nothing at the gate', () => {
    expect(s.summary()).toEqual({ expected: 0, inside: 0, exitedToday: 0, oldestInside: null, overdueReturnable: 0 });
  });
});

describe('S-81 mark OUT with document check', () => {
  it('TC-S81-01 inward scrap without tare → tareWeighed false, canExit false', () => {
    const { pass } = addScrapReceipt('UNLOADED');
    const c = s.exitChecklist(pass);
    expect(c.checks).toEqual({ tareWeighed: false });
    expect(c.canExit).toBe(false);
  });

  it('TC-S81-02 inward scrap with tare recorded → canExit', () => {
    const { pass } = addScrapReceipt('WEIGHED_TARE', 'UK06AB1234', { tare: 6200 });
    expect(s.exitChecklist(pass)).toMatchObject({ checks: { tareWeighed: true }, canExit: true });
    const later = addScrapReceipt('APPROVED', 'UK06AB5555', { tare: 6200 });
    expect(s.exitChecklist(later.pass).canExit).toBe(true);
  });

  it('TC-S81-03 outward with invoice + e-way bill but no seal → blocked until the seal no. is entered', () => {
    const { pass } = addOutward({ invoice: true, eway: true });
    const c = s.exitChecklist(pass);
    expect(c.canExit).toBe(false);
    expect(c.checks).toEqual({ invoice: true, ewayBill: true, seal: false });
    expect(s.exitChecklist(pass, { sealNo: 'SL-4471' }).canExit).toBe(true);
  });

  it('TC-S81-04 outward with no invoice → "Invoice missing"', () => {
    const { pass } = addOutward();
    const c = s.exitChecklist(pass, { sealNo: 'SL-1' });
    expect(c.canExit).toBe(false);
    expect(c.missing).toContain('Invoice missing');
  });

  it('TC-S81-05 scrap / returnable approval PENDING / APPROVED / REJECTED → false / true / false', () => {
    for (const type of ['SCRAP', 'RETURNABLE'] as const) {
      expect(s.exitChecklist(addApprovedPass(type, 'PENDING')).canExit).toBe(false);
      expect(s.exitChecklist(addApprovedPass(type, 'APPROVED')).canExit).toBe(true);
      expect(s.exitChecklist(addApprovedPass(type, 'REJECTED')).canExit).toBe(false);
    }
    expect(s.exitChecklist(addApprovedPass('SCRAP', 'PENDING')).reason).toBe('Awaiting approval');
  });

  it('TC-S81-07 markOut when canExit: outAt = now, status CLOSED, moves to Exited today, emits gate.out', () => {
    asRole('GS');
    const { pass } = addScrapReceipt('WEIGHED_TARE', 'UK06AB1234', { tare: 6200 });
    const seen: string[] = [];
    const off = on('gate.out', ({ gatePassId }) => void seen.push(gatePassId));
    const out = s.markOut(pass.id);
    off();
    expect(out.status).toBe('CLOSED');
    expect(out.outAt).toBe(new Date().toISOString());
    expect(seen).toEqual([pass.id]);
    const b = s.board();
    expect(b.inside.find((c) => c.id === pass.id)).toBeUndefined();
    expect(b.exited.find((c) => c.id === pass.id)).toBeDefined();
  });

  it('TC-S81-07b markOut on an outward pass stores the seal no.', () => {
    asRole('GS');
    const { pass } = addOutward({ invoice: true, eway: true });
    const out = s.markOut(pass.id, { sealNo: ' SL-4471 ' });
    expect(out).toMatchObject({ status: 'CLOSED', sealNo: 'SL-4471' });
  });

  it('TC-S81-08 markOut when not canExit throws ExitBlockedError listing the missing items', () => {
    asRole('GS');
    const { pass } = addOutward();
    let err: unknown;
    try { s.markOut(pass.id); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(ExitBlockedError);
    expect((err as ExitBlockedError).missing).toEqual(['Invoice missing', 'E-way bill no. missing', 'Seal no. missing']);
    expect(getDb().gatePasses[pass.id].status).toBe('INSIDE');
  });

  it('TC-S81-08b only Gate Security / Plant Head may mark OUT', () => {
    asRole('SD');
    const { pass } = addScrapReceipt('WEIGHED_TARE', 'UK06AB1234', { tare: 6200 });
    expect(() => s.markOut(pass.id)).toThrow(/role/i);
  });
});

describe('S-82 returnable gate pass', () => {
  const input = (over: Partial<s.ReturnableInput> = {}): s.ReturnableInput => ({
    party: 'Shree Engineering Works, Rudrapur', items: [{ desc: 'Die 600mm', qty: 1, mark: 'D-17' }], purpose: 'Repair of worn die lips', expectedReturn: '2027-01-05', ...over,
  });

  beforeEach(() => asRole('SK'));

  it('TC-S82-01 createReturnable → PLX/GPR/26-27/0001, PENDING_APPROVAL, approval GATE_PASS', () => {
    const gp = s.createReturnable(input());
    expect(gp.passNo).toBe('PLX/GPR/26-27/0001');
    expect(gp.status).toBe('PENDING_APPROVAL');
    expect(gp.items).toEqual([{ desc: 'Die 600mm', qty: 1, mark: 'D-17', returnedQty: 0 }]);
    const ap = getDb().approvals[gp.approvalId!];
    expect(ap).toMatchObject({ type: 'GATE_PASS', refType: 'GATE_PASS', refId: gp.id, status: 'PENDING' });
    expect(s.partyName(gp)).toBe('Shree Engineering Works, Rudrapur');
  });

  it('TC-S82-02 an expected return date in the past, or no items → validation error', () => {
    expect(() => s.createReturnable(input({ expectedReturn: addDays(today(), -1) }))).toThrow(/return date/i);
    expect(() => s.createReturnable(input({ items: [] }))).toThrow(/item/i);
    expect(() => s.createReturnable(input({ items: [{ desc: 'Roller', qty: 0 }] }))).toThrow(/qty/i);
    expect(() => s.createReturnable(input({ party: ' ' }))).toThrow(/party/i);
  });

  it('TC-S82-03 approve, then gate OUT → status OUT', () => {
    const gp = s.createReturnable(input());
    asRole('PH');
    approve(gp.approvalId!);
    expect(getDb().gatePasses[gp.id]).toMatchObject({ status: 'APPROVED', approvedBy: 'PH' });
    asRole('GS');
    const out = s.markOut(gp.id, { vehicleNo: 'uk06 ab 1234' });
    expect(out).toMatchObject({ status: 'OUT', vehicleNo: 'UK06AB1234' });
    expect(out.outAt).toBeDefined();
  });

  it('TC-S82-03b a rejected returnable cannot go out', () => {
    const gp = s.createReturnable(input());
    asRole('PH');
    reject(gp.approvalId!, 'Send to the other vendor');
    expect(getDb().gatePasses[gp.id].status).toBe('REJECTED');
    asRole('GS');
    expect(() => s.markOut(gp.id)).toThrow(ExitBlockedError);
  });

  const outWithTwo = () => {
    const gp = s.createReturnable(input({ items: [{ desc: 'Die 600mm', qty: 1, mark: 'D-17' }, { desc: 'Nip roller', qty: 2, mark: 'R-04' }] }));
    asRole('PH');
    approve(gp.approvalId!);
    asRole('GS');
    s.markOut(gp.id);
    return gp;
  };

  it('TC-S82-04 2 items out, item 1 returned → PARTLY_RETURNED', () => {
    const gp = outWithTwo();
    const r = s.markReturned(gp.id, [{ index: 0, qty: 1 }]);
    expect(r.status).toBe('PARTLY_RETURNED');
    expect(r.items![0].returnedQty).toBe(1);
  });

  it('TC-S82-05 then item 2 returned (in two lots) → CLOSED', () => {
    const gp = outWithTwo();
    s.markReturned(gp.id, [{ index: 0, qty: 1 }]);
    expect(s.markReturned(gp.id, [{ index: 1, qty: 1 }]).status).toBe('PARTLY_RETURNED');
    const r = s.markReturned(gp.id, [{ index: 1, qty: 1 }]);
    expect(r.status).toBe('CLOSED');
    expect(s.returnLog(gp.id)).toHaveLength(3);
  });

  it('TC-S82-06 returning more than was sent → validation error', () => {
    const gp = outWithTwo();
    expect(() => s.markReturned(gp.id, [{ index: 1, qty: 3 }])).toThrow(/more than/i);
    expect(() => s.markReturned(gp.id, [{ index: 0, qty: 0 }])).toThrow();
    expect(getDb().gatePasses[gp.id].status).toBe('OUT');
  });

  it('TC-S82-06b mark returned is not allowed before the items have gone out', () => {
    const gp = s.createReturnable(input());
    asRole('GS');
    expect(() => s.markReturned(gp.id, [{ index: 0, qty: 1 }])).toThrow();
  });

  it('TC-S82-07 isOverdue(pass, 06-Jan) with expected 05-Jan: OUT → true, CLOSED → false', () => {
    const base = { type: 'RETURNABLE' as const, expectedReturn: '2027-01-05' };
    expect(s.isOverdue({ ...base, status: 'OUT' }, '2027-01-06')).toBe(true);
    expect(s.isOverdue({ ...base, status: 'PARTLY_RETURNED' }, '2027-01-06')).toBe(true);
    expect(s.isOverdue({ ...base, status: 'CLOSED' }, '2027-01-06')).toBe(false);
    expect(s.isOverdue({ ...base, status: 'OUT' }, '2027-01-05')).toBe(false);
    expect(s.isOverdue({ ...base, type: 'OUTWARD', status: 'OUT' }, '2027-01-06')).toBe(false);
  });
});

describe('S-83 register', () => {
  it('TC-S83-02 filter type RETURNABLE + overdue only', () => {
    addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), -2), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }] });
    addPass({ type: 'RETURNABLE', status: 'OUT', expectedReturn: addDays(today(), 3), items: [{ desc: 'Die', qty: 1, returnedQty: 0 }] });
    addPass({ type: 'RETURNABLE', status: 'CLOSED', expectedReturn: addDays(today(), -9), items: [{ desc: 'Die', qty: 1, returnedQty: 1 }] });
    addOutward();
    expect(s.register({})).toHaveLength(4);
    expect(s.register({ type: 'RETURNABLE' })).toHaveLength(3);
    const od = s.register({ type: 'RETURNABLE', overdueOnly: true });
    expect(od).toHaveLength(1);
    expect(od[0].overdue).toBe(true);
  });

  it('TC-S83-02b date and status filters', () => {
    addPass({ type: 'INWARD', status: 'CLOSED', inAt: yesterdayAt(9), createdAt: yesterdayAt(9), outAt: yesterdayAt(11) });
    addPass({ type: 'INWARD', status: 'INSIDE' });
    expect(s.register({ from: today() })).toHaveLength(1);
    expect(s.register({ to: addDays(today(), -1) })).toHaveLength(1);
    expect(s.register({ status: 'CLOSED' })).toHaveLength(1);
  });

  it('TC-S83-01b rows are plant-scoped', () => {
    addPass({ type: 'INWARD', status: 'INSIDE' });
    asRole('PH', 'PLM');
    expect(s.register({})).toHaveLength(0);
  });
});
