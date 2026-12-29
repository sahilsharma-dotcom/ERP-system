import { api } from '@/api';
import { asRole, loadFixture } from '@/test/helpers';
import { ForbiddenError, InvalidTransitionError, ValidationError } from '@/lib/errors';
import { getStock } from '@/lib/stock';
import { getDb, transact } from '@/store/db';
import { addDays, istDate, today } from '@/lib/time';
import { SCRAP_DEALERS } from '../seed';
import { seedReceiptSlip } from '@/modules/weighbridge/scrapFlow';
import {
  AlreadyBilledError, AlreadyPendingError, OverpaymentError, ReceiptLockedError, TareNotLessThanGrossError, VehicleAlreadyInsideError,
} from '../errors';
import { dealerStats, lastRates, todayAverageRate } from '../service';
import { STD_RATES, dealersOnly, toApproved, toAtGate, toDeducted, toPending, toSorted, toTare, toUnloaded } from './flow';

const receipt = (id: string) => getDb().scrapReceipts[id];
const bale = (gradeId: string) => getStock({ zoneId: 'PLX-BALE_YARD', itemId: 'PET_BALES', gradeId });

beforeEach(() => dealersOnly());

describe('S-10 truck IN', () => {
  it('TC-S10-11 creates a linked INWARD gate pass and an AT_GATE receipt', async () => {
    const { gatePass, receipt: r } = await api.gate.truckIn({ vehicle: 'UK06AB1234', dealerId: 'D-01', driverName: 'Ramesh Kumar', driverMobile: '9876543210', materialType: 'PET bales' });
    expect(gatePass.passNo).toBe('PLX/GPI/26-27/0001');
    expect(gatePass.type).toBe('INWARD');
    expect(r.status).toBe('AT_GATE');
    expect(r.gatePassId).toBe(gatePass.id);
    expect(gatePass.refId).toBe(r.id);
    expect(r.inAt).toBe(new Date().toISOString());
    expect(gatePass.inAt).toBe(new Date().toISOString());
  });
  it('TC-S10-13 the same vehicle cannot come in twice while inside', async () => {
    await toAtGate();
    const before = Object.keys(getDb().gatePasses).length;
    await expect(api.gate.truckIn({ vehicle: 'uk06ab1234', dealerId: 'D-02' })).rejects.toBeInstanceOf(VehicleAlreadyInsideError);
    expect(Object.keys(getDb().gatePasses)).toHaveLength(before);
    expect(Object.keys(getDb().scrapReceipts)).toHaveLength(1);
  });
  it('TC-S10-14 allowed again after the vehicle was marked OUT', async () => {
    const id = await toAtGate();
    transact((db) => { const gp = db.gatePasses[db.scrapReceipts[id].gatePassId]; gp.status = 'CLOSED'; gp.outAt = new Date().toISOString(); });
    const again = await api.gate.truckIn({ vehicle: 'UK06AB1234', dealerId: 'D-01' });
    expect(again.gatePass.passNo).toBe('PLX/GPI/26-27/0002');
    expect(again.receipt.id).not.toBe(id);
  });
  it('validates the vehicle number and dealer', async () => {
    await expect(api.gate.truckIn({ vehicle: '12AB', dealerId: 'D-01' })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.gate.truckIn({ vehicle: 'UK06AB1234', dealerId: '' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('lists trucks inside, newest first', async () => {
    await toAtGate({ vehicle: 'UP25T5678' });
    vi.setSystemTime(new Date(Date.now() + 60000));
    await toAtGate();
    expect((await api.gate.insideScrap()).map((t) => t.vehicleNo)).toEqual(['UK06AB1234', 'UP25T5678']);
  });
});

describe('E1 status machine via the api', () => {
  it('TC-E1-SM-03 an illegal change throws InvalidTransitionError and leaves the receipt unchanged', async () => {
    const id = await toAtGate();
    const before = structuredClone(receipt(id));
    await expect(api.procurement.recordTare(id, 6200)).rejects.toBeInstanceOf(InvalidTransitionError);
    await expect(api.procurement.saveSorting(id, { CLEAR: 1 })).rejects.toBeInstanceOf(InvalidTransitionError);
    expect(receipt(id)).toEqual(before);
  });
});

describe('S-11 weighbridge', () => {
  it('TC-S11-02 recordGross sets WEIGHED_GROSS with a weigh slip no. and time', async () => {
    const id = await toAtGate();
    const r = await api.procurement.recordGross(id, 18450);
    expect(r).toMatchObject({ status: 'WEIGHED_GROSS', gross: 18450, weighSlipNo: 'PLX/WBS/26-27/0001', grossAt: new Date().toISOString() });
  });
  it('TC-S11-04 invalid gross weights are rejected', async () => {
    const id = await toAtGate();
    for (const kg of [999, 60001, 12345.5, -5]) await expect(api.procurement.recordGross(id, kg)).rejects.toBeInstanceOf(ValidationError);
    expect(receipt(id).status).toBe('AT_GATE');
  });
  it('TC-S11-05 1,000 and 60,000 are accepted', async () => {
    await expect(api.procurement.recordGross(await toAtGate(), 1000)).resolves.toMatchObject({ gross: 1000 });
    await expect(api.procurement.recordGross(await toAtGate({ vehicle: 'UP25T5678' }), 60000)).resolves.toMatchObject({ gross: 60000 });
  });
  it('TC-S11-06 markUnloaded on WEIGHED_GROSS', async () => {
    const id = await toAtGate();
    await api.procurement.recordGross(id, 18450);
    expect((await api.procurement.markUnloaded(id)).status).toBe('UNLOADED');
  });
  it('TC-S11-07 markUnloaded on AT_GATE throws', async () => {
    await expect(api.procurement.markUnloaded(await toAtGate())).rejects.toBeInstanceOf(InvalidTransitionError);
  });
  it('TC-S11-08 recordTare stores the net', async () => {
    const id = await toUnloaded();
    expect(await api.procurement.recordTare(id, 6200)).toMatchObject({ status: 'WEIGHED_TARE', tare: 6200, net: 12250 });
  });
  it('TC-S11-09 tare equal to or above gross is blocked', async () => {
    const id = await toUnloaded();
    await expect(api.procurement.recordTare(id, 18450)).rejects.toBeInstanceOf(TareNotLessThanGrossError);
    await expect(api.procurement.recordTare(id, 19000)).rejects.toBeInstanceOf(TareNotLessThanGrossError);
  });
  it('the weighbridge queue lists awaiting gross and awaiting tare', async () => {
    await toAtGate();
    await toAtGate({ vehicle: 'UP25T5678' });
    await toUnloaded({ vehicle: 'DL1CAB1234' });
    const q = await api.procurement.weighbridgeQueue();
    expect(q.awaitingGross).toHaveLength(2);
    expect(q.awaitingTare).toHaveLength(1);
  });
  it('roles: GS cannot weigh, SK can mark unloaded', async () => {
    const id = await toAtGate();
    asRole('GS');
    await expect(api.procurement.recordGross(id, 18450)).rejects.toBeInstanceOf(ForbiddenError);
    asRole('WB');
    await api.procurement.recordGross(id, 18450);
    asRole('SK');
    await expect(api.procurement.markUnloaded(id)).resolves.toMatchObject({ status: 'UNLOADED' });
  });
});

describe('S-12 sorting', () => {
  it('TC-S12-09 saveSorting with valid rows → SORTED with grade rows', async () => {
    const id = await toSorted();
    expect(receipt(id).status).toBe('SORTED');
    expect(receipt(id).lines.map((l) => [l.gradeId, l.sortedKg])).toEqual([['CLEAR', 8100], ['GREEN', 2400], ['BROWN', 0], ['MIXED', 1500], ['REJECTS', 250]]);
  });
  it('TC-S12-10 a negative kg throws', async () => {
    const id = await toTare();
    await expect(api.procurement.saveSorting(id, { CLEAR: 12500, REJECTS: -250 })).rejects.toBeInstanceOf(ValidationError);
  });
  it('outside the tolerance is blocked', async () => {
    const id = await toTare();
    await expect(api.procurement.saveSorting(id, { CLEAR: 12400 })).rejects.toBeInstanceOf(ValidationError);
  });
  it('TC-S12-11 re-sorting while DEDUCTED or RATE_PENDING_APPROVAL goes back to SORTED', async () => {
    const id = await toDeducted();
    await api.procurement.saveSorting(id, { CLEAR: 8000, GREEN: 2500, MIXED: 1500, REJECTS: 250 });
    expect(receipt(id).status).toBe('SORTED');
    await api.procurement.saveDeductions(id, {});
    const ap = await api.procurement.submitRates(id, STD_RATES);
    await api.procurement.saveSorting(id, { CLEAR: 8100, GREEN: 2400, MIXED: 1500, REJECTS: 250 });
    expect(receipt(id).status).toBe('SORTED');
    expect(getDb().approvals[ap.id].status).not.toBe('PENDING');
  });
  it('TC-S12-12 sorting an APPROVED receipt throws ReceiptLockedError', async () => {
    const { id } = await toApproved();
    await expect(api.procurement.saveSorting(id, { CLEAR: 8100, GREEN: 2400, MIXED: 1500, REJECTS: 250 })).rejects.toBeInstanceOf(ReceiptLockedError);
  });
});

describe('S-13 deductions', () => {
  it('TC-S13-11 saveDeductions → DEDUCTED with accepted kg per grade', async () => {
    const id = await toDeducted();
    const r = receipt(id);
    expect(r.status).toBe('DEDUCTED');
    expect(Object.fromEntries(r.lines.map((l) => [l.gradeId, l.acceptedKg]))).toEqual({ CLEAR: 7675, GREEN: 2400, BROWN: 0, MIXED: 1500, REJECTS: 0 });
  });
  it('rejects bad percentages', async () => {
    const id = await toSorted();
    await expect(api.procurement.saveDeductions(id, { CLEAR: { moisturePct: 120 } })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('S-14 rate fixation', () => {
  it('TC-S14-05 today\'s average is weighted by kg', async () => {
    await toApproved({ sorting: { CLEAR: 5000, GREEN: 4000, MIXED: 3000, REJECTS: 250 }, deductions: {}, rates: { CLEAR: 31, GREEN: 24, MIXED: 16 } });
    await toApproved({ vehicle: 'UP25T5678', gross: 22000, tare: 6000, sorting: { CLEAR: 15000, GREEN: 1000 }, deductions: {}, rates: { CLEAR: 33, GREEN: 24 }, remarks: { CLEAR: 'Premium bottles' } });
    expect(todayAverageRate('CLEAR')).toMatchObject({ rate: 32.5, asOf: today() });
  });
  it('TC-S14-06 with no receipts today it falls back to the last day with data', async () => {
    await toApproved({ rates: { CLEAR: 31.5, GREEN: 24, MIXED: 16 } });
    const yday = today();
    vi.setSystemTime(new Date(Date.now() + 2 * 86400000));
    expect(todayAverageRate('CLEAR')).toMatchObject({ rate: 31.5, asOf: yday });
  });
  it('TC-S14-12 submitRates → RATE_PENDING_APPROVAL and one SCRAP_RATE approval', async () => {
    const { id, approvalId } = await toPending();
    expect(receipt(id).status).toBe('RATE_PENDING_APPROVAL');
    const aps = Object.values(getDb().approvals);
    expect(aps).toHaveLength(1);
    expect(aps[0]).toMatchObject({ id: approvalId, type: 'SCRAP_RATE', refType: 'SCRAP_RECEIPT', refId: id, status: 'PENDING', keyValue: 253275 + 2400 * 24 + 1500 * 16 });
  });
  it('TC-S14-13 a grade with accepted kg but no rate is invalid', async () => {
    const id = await toDeducted();
    await expect(api.procurement.submitRates(id, { CLEAR: 33, GREEN: 24 })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.procurement.submitRates(id, { CLEAR: 33.125, GREEN: 24, MIXED: 16 })).rejects.toBeInstanceOf(ValidationError);
  });
  it('TC-S14-14 a second submit while pending throws AlreadyPendingError', async () => {
    const { id } = await toPending();
    await expect(api.procurement.submitRates(id, STD_RATES)).rejects.toBeInstanceOf(AlreadyPendingError);
    expect(Object.values(getDb().approvals)).toHaveLength(1);
  });
  it('a flagged rate needs a remark (threshold from plant settings)', async () => {
    await toApproved({ rates: { CLEAR: 32, GREEN: 24, MIXED: 16 } });
    const id = await toDeducted({ vehicle: 'UP25T5678' });
    await expect(api.procurement.submitRates(id, { CLEAR: 34, GREEN: 24, MIXED: 16 })).rejects.toBeInstanceOf(ValidationError);
    await api.masters.updateSettings({ rateThresholdPct: 10 });
    await expect(api.procurement.submitRates(id, { CLEAR: 34, GREEN: 24, MIXED: 16 })).resolves.toMatchObject({ status: 'PENDING' });
  });
});

describe('S-15 approval → PO + GRN + stock', () => {
  it('TC-S15-02 approve creates a post-facto PO and a GRN linked to the receipt', async () => {
    const { id, approvalId } = await toPending();
    await api.procurement.approveScrapRate(approvalId);
    const r = receipt(id);
    expect(r.status).toBe('APPROVED');
    const po = getDb().purchaseOrders[r.poId!];
    const grn = getDb().grns[r.grnId!];
    expect(po).toMatchObject({ poNo: 'PLX/PO/26-27/0001', postFacto: true, scrapReceiptId: id });
    expect(grn).toMatchObject({ grnNo: 'PLX/GRN/26-27/0001', scrapReceiptId: id, poId: po.id, zoneId: 'PLX-BALE_YARD' });
  });
  it('TC-S15-03 Bale Yard stock rises by exactly the accepted kg; nothing for 0-kg grades', async () => {
    const before = { CLEAR: bale('CLEAR'), GREEN: bale('GREEN'), MIXED: bale('MIXED'), REJECTS: bale('REJECTS') };
    await toApproved();
    expect(bale('CLEAR') - before.CLEAR).toBe(7675);
    expect(bale('GREEN') - before.GREEN).toBe(2400);
    expect(bale('MIXED') - before.MIXED).toBe(1500);
    expect(bale('REJECTS') - before.REJECTS).toBe(0);
    expect(Object.values(getDb().stockMovements).some((m) => m.gradeId === 'REJECTS' || m.gradeId === 'BROWN')).toBe(false);
  });
  it('TC-S15-04 movements reference the GRN, one per grade', async () => {
    const { id } = await toApproved();
    const mv = Object.values(getDb().stockMovements);
    expect(mv).toHaveLength(3);
    for (const m of mv) expect(m).toMatchObject({ refType: 'GRN', refId: receipt(id).grnId });
  });
  it('TC-S15-06 modified rates are used and both versions stored', async () => {
    const { id, approvalId } = await toPending();
    await api.procurement.approveScrapRate(approvalId, { CLEAR: 32.5, GREEN: 24, MIXED: 16 });
    const r = receipt(id);
    expect(getDb().purchaseOrders[r.poId!].lines.find((l) => l.gradeId === 'CLEAR')!.rate).toBe(32.5);
    expect(getDb().grns[r.grnId!].lines.find((l) => l.gradeId === 'CLEAR')!.rate).toBe(32.5);
    const ap = getDb().approvals[approvalId];
    expect((ap.originalValues as { rates: Record<string, number> }).rates.CLEAR).toBe(33);
    expect((ap.finalValues as { rates: Record<string, number> }).rates.CLEAR).toBe(32.5);
    expect(r.lines.find((l) => l.gradeId === 'CLEAR')).toMatchObject({ rate: 33, finalRate: 32.5 });
  });
  it('TC-S15-07 reject needs a reason', async () => {
    const { approvalId } = await toPending();
    await expect(api.procurement.rejectScrapRate(approvalId, '')).rejects.toBeInstanceOf(ValidationError);
  });
  it('TC-S15-08 reject → REJECTED, no PO or GRN, approval closed with the reason', async () => {
    const { id, approvalId } = await toPending();
    await api.procurement.rejectScrapRate(approvalId, 'Too high');
    expect(receipt(id).status).toBe('REJECTED');
    expect(Object.keys(getDb().purchaseOrders)).toHaveLength(0);
    expect(Object.keys(getDb().grns)).toHaveLength(0);
    expect(getDb().approvals[approvalId]).toMatchObject({ status: 'REJECTED', reason: 'Too high' });
  });
  it('TC-S15-09 after a reject a new submit creates a new approval; the old one stays closed', async () => {
    const { id, approvalId } = await toPending();
    await api.procurement.rejectScrapRate(approvalId, 'Too high');
    const again = await api.procurement.submitRates(id, { CLEAR: 32, GREEN: 24, MIXED: 16 });
    expect(again.id).not.toBe(approvalId);
    expect(getDb().approvals[approvalId].status).toBe('REJECTED');
    expect(receipt(id).status).toBe('RATE_PENDING_APPROVAL');
  });
  it('TC-S15-11 the pending count goes 1 → 0 after approval', async () => {
    const { approvalId } = await toPending();
    expect(await api.approvals.pendingCount()).toBe(1);
    await api.procurement.approveScrapRate(approvalId);
    expect(await api.approvals.pendingCount()).toBe(0);
  });
  it('TC-S15-12 a non-PH role cannot approve', async () => {
    const { approvalId } = await toPending();
    asRole('PO');
    await expect(api.procurement.approveScrapRate(approvalId)).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('the generic approvals api approves the same way (inbox path)', async () => {
    const { id, approvalId } = await toPending();
    await api.approvals.approve(approvalId);
    expect(receipt(id).status).toBe('APPROVED');
  });
});

describe('S-16 bills', () => {
  it('TC-S16-07 unregistered dealer → self-invoice with RCM and the CA note', async () => {
    const { id } = await toApproved({ dealerId: 'D-01' });
    const b = await api.procurement.createBill(id);
    expect(b).toMatchObject({ billNo: 'PLX/SIV/26-27/0001', kind: 'SELF_INVOICE', rcm: true, note: 'Treatment to be confirmed by CA' });
  });
  it('TC-S16-09 createBill → BILLED, linked to receipt and GRN', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    const b = await api.procurement.createBill(id, { supplierInvoiceNo: 'SP/778', supplierInvoiceDate: '2026-12-23' });
    const r = receipt(id);
    expect(r.status).toBe('BILLED');
    expect(r.billId).toBe(b.id);
    expect(b.grnId).toBe(r.grnId);
    expect(b).toMatchObject({ billNo: 'PLX/PB/26-27/0001', rcm: false, igst: 0 });
    expect(b.cgst + b.sgst).toBeCloseTo(b.taxable * 0.05, 2);
  });
  it('TC-S16-10 billing twice throws AlreadyBilledError', async () => {
    const { id } = await toApproved();
    await api.procurement.createBill(id);
    await expect(api.procurement.createBill(id)).rejects.toBeInstanceOf(AlreadyBilledError);
  });
  it('registered dealer: invoice no. and date required; difference from GRN is kept', async () => {
    const { id } = await toApproved({ dealerId: 'D-02' });
    await expect(api.procurement.createBill(id, {})).rejects.toBeInstanceOf(ValidationError);
    const b = await api.procurement.createBill(id, { supplierInvoiceNo: 'SP/1', supplierInvoiceDate: '2026-12-23', amount: 253275 + 57600 + 24000 + 500 });
    expect(b.differsBy).toBe(500);
  });
  it('a bill on a non-approved receipt is not allowed', async () => {
    const id = await toDeducted();
    await expect(api.procurement.createBill(id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });
});

describe('S-17 payments', () => {
  const billFor = async () => {
    const { id } = await toApproved({ rates: { CLEAR: 33, GREEN: 24, MIXED: 16 } });
    return { id, bill: await api.procurement.createBill(id) };
  };
  it('TC-S17-01 due date = bill date + paymentDays, PENDING', async () => {
    const { bill } = await billFor();
    expect(bill).toMatchObject({ date: '2026-12-23', dueDate: '2026-12-24', paymentStatus: 'PENDING' });
  });
  it('TC-S17-02 / 03 part payment then full payment marks the receipt PAID', async () => {
    // Only Clear accepted (7,675 kg × ₹33 = ₹2,53,275); D-01 is unregistered (RCM) so the dealer is paid the taxable value.
    const { id } = await toApproved({ sorting: { CLEAR: 8100, REJECTS: 4150 }, rates: { CLEAR: 33 } });
    const bill = await api.procurement.createBill(id);
    expect(bill.total).toBe(253275);
    const p1 = await api.procurement.recordPayment(bill.id, { amount: 100000, mode: 'UPI', reference: 'UTR123' });
    expect(p1.paymentStatus).toBe('PART_PAID');
    expect((await api.procurement.bill(bill.id)).balance).toBe(153275);
    const p2 = await api.procurement.recordPayment(bill.id, { amount: 153275, mode: 'NEFT', reference: 'UTR456' });
    expect(p2.paymentStatus).toBe('PAID');
    expect(receipt(id).status).toBe('PAID');
  });
  it('TC-S17-04 overpayment throws', async () => {
    const { bill } = await billFor();
    await expect(api.procurement.recordPayment(bill.id, { amount: bill.total + 1, mode: 'CASH' })).rejects.toBeInstanceOf(OverpaymentError);
  });
  it('TC-S17-05 invalid mode / missing reference', async () => {
    const { bill } = await billFor();
    await expect(api.procurement.recordPayment(bill.id, { amount: 10, mode: 'CARD' })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.procurement.recordPayment(bill.id, { amount: 10, mode: 'UPI' })).rejects.toBeInstanceOf(ValidationError);
    await expect(api.procurement.recordPayment(bill.id, { amount: 10, mode: 'CASH' })).resolves.toMatchObject({ paymentStatus: 'PART_PAID' });
  });
});

describe('S-19 dealers', () => {
  it('TC-S19-02 dealerStats counts only the last 90 days', async () => {
    const id = await toTare();
    const copy = (days: number, newId: string) => transact((db) => {
      const r = JSON.parse(JSON.stringify(db.scrapReceipts[id]));
      r.id = newId;
      r.inAt = new Date(Date.now() - days * 86400000).toISOString();
      db.scrapReceipts[newId] = r;
      seedReceiptSlip(db, r, { gross: 18450, grossAt: r.inAt, tare: 6200, tareAt: r.inAt });
    });
    copy(90, 'sr_old90');
    copy(91, 'sr_old91');
    const s = dealerStats('D-01', today());
    expect(s.trucks).toBe(2);
    expect(s.netKg).toBe(12250 * 2);
  });
  it('TC-S19-10 a quick-added dealer is in the supplier list and the dealer master', async () => {
    const p = await api.parties.create({ type: 'supplier', kind: 'SCRAP_DEALER', name: 'New Kabadi', town: 'Bareilly', mobile: '9876543210', gstRegistered: false });
    expect((await api.parties.list({ type: 'supplier' })).map((x) => x.id)).toContain(p.id);
    expect((await api.procurement.dealers()).map((x) => x.id)).toContain(p.id);
  });
});

describe('procurement fixture', () => {
  beforeEach(() => loadFixture('procurement'));
  it('TC-S19-09 15 dealers, 50–70% unregistered, all in the five towns', () => {
    const ds = Object.values(getDb().parties).filter((p) => p.kind === 'SCRAP_DEALER');
    expect(ds).toHaveLength(15);
    const unreg = ds.filter((d) => !d.gstRegistered).length / ds.length;
    expect(unreg).toBeGreaterThanOrEqual(0.5);
    expect(unreg).toBeLessThanOrEqual(0.7);
    for (const d of ds) expect(['Kashipur', 'Rudrapur', 'Moradabad', 'Bareilly', 'Haldwani']).toContain(d.town);
    expect(getDb().parties['D-01']).toMatchObject({ name: 'Gupta Traders', town: 'Rudrapur', gstRegistered: false });
    expect(getDb().parties['D-02']).toMatchObject({ name: 'Sharma Plastics', town: 'Kashipur', gstRegistered: true, gstin: '05AABCS1234F1Z5' });
    expect(SCRAP_DEALERS).toHaveLength(15);
  });
  it('TC-S14-03 lastRates for D-01 / CLEAR: 5 newest first, each dated', () => {
    const pts = lastRates('D-01', 'CLEAR', 5);
    expect(pts).toHaveLength(5);
    for (let i = 1; i < pts.length; i++) expect(pts[i - 1].date >= pts[i].date).toBe(true);
    for (const p of pts) expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('TC-S14-04 a dealer with 2 past receipts gets 2 entries', () => {
    expect(lastRates('D-15', 'CLEAR', 5)).toHaveLength(2);
  });
  it('TC-S14-15 past receipts cover ≥ 55 of the last 60 days for Clear', () => {
    const days = new Set<string>();
    const from = addDays(today(), -60);
    for (const r of Object.values(getDb().scrapReceipts)) {
      const d = istDate(r.inAt);
      if (d >= from && d < today() && r.lines.some((l) => l.gradeId === 'CLEAR' && l.finalRate)) days.add(d);
    }
    expect(days.size).toBeGreaterThanOrEqual(55);
  });
  it('today\'s Clear average is the standard ₹32.00', () => {
    expect(todayAverageRate('CLEAR')).toMatchObject({ rate: 32, asOf: today() });
  });
  it('S-10 demo data: 3 trucks inside at different stages; every status in the list', async () => {
    const inside = await api.gate.insideScrap();
    expect(inside).toHaveLength(3);
    expect(new Set(inside.map((t) => t.status))).toEqual(new Set(['AT_GATE', 'WEIGHED_GROSS', 'UNLOADED']));
    const sum = await api.procurement.summary();
    for (const s of ['SORTED', 'DEDUCTED', 'RATE_PENDING_APPROVAL', 'REJECTED', 'APPROVED', 'BILLED', 'PAID'] as const) expect(sum.byStatus[s]).toBeGreaterThan(0);
    expect(await api.approvals.pendingCount()).toBe(1);
  });
  it('dues cover every bucket', async () => {
    const buckets = new Set((await api.procurement.dues()).map((d) => d.bucket));
    expect(buckets).toEqual(new Set(['OVERDUE', 'DUE_TODAY', 'UPCOMING']));
  });
  it('the fixture is modest in size', () => {
    expect(JSON.stringify(getDb()).length).toBeLessThan(900_000);
  });
  it('an approval on the seeded pending receipt works end to end', async () => {
    const ap = Object.values(getDb().approvals).find((a) => a.status === 'PENDING')!;
    await api.procurement.approveScrapRate(ap.id);
    expect(getDb().scrapReceipts[ap.refId].status).toBe('APPROVED');
  });
});
