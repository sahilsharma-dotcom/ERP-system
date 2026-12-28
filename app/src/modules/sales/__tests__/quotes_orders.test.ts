import { api } from '@/api';
import { salesApi } from '../api';
import { on } from '@/lib/events';
import { loadFixture, asRole } from '@/test/helpers';
import { InvalidTransitionError, ValidationError } from '@/lib/errors';
import type { DiscountPayload } from '../orders.service';

const BAG = { widthMm: 560, lengthMm: 910, gsm: 78, colour: 'White', laminated: true, printColours: 2, artworkRef: 'ART-2291' };

beforeEach(() => {
  loadFixture('sales', { role: 'SD' });
});

const blackLine = (over: Record<string, unknown> = {}) => ({ itemId: 'RPSF', gradeId: 'SOLID_BLACK', qty: 5000, rate: 98, discountPct: 0, ...over });

async function acceptedQuote(lines = [blackLine({ discountPct: 2 })]) {
  const q = await salesApi.createQuote({ customerId: 'C-01', lines });
  await salesApi.markSent(q.id);
  return salesApi.markAccepted(q.id);
}

describe('S-71 quotes (service)', () => {
  it('TC-S71-04 create → Draft, markSent → Sent, markAccepted → Accepted; Accepted → Draft is not allowed', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-01', lines: [blackLine()] });
    expect(q.status).toBe('DRAFT');
    expect(q.quoteNo).toBe('PLX/QT/26-27/0001');
    expect(q.validUntil).toBe('2027-01-07');
    expect(q.lines[0].listRate).toBe(98);
    expect((await salesApi.markSent(q.id)).status).toBe('SENT');
    expect((await salesApi.markAccepted(q.id)).status).toBe('ACCEPTED');
    await expect(salesApi.markDraft(q.id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('TC-S71-05 an un-accepted quote past validity reads as EXPIRED and cannot be sent', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-01', date: '2026-12-01', validUntil: '2026-12-15', lines: [blackLine()] });
    expect(q.status).toBe('EXPIRED');
    expect((await salesApi.quotes({ status: 'EXPIRED' })).map((x) => x.id)).toEqual([q.id]);
    await expect(salesApi.markSent(q.id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('TC-S71-03 quote view: GST split by place of supply for C-01 / C-02', async () => {
    const q1 = await salesApi.createQuote({ customerId: 'C-01', lines: [blackLine()] });
    const v1 = await salesApi.quoteView(q1.id);
    expect(v1.totals).toMatchObject({ taxable: 490000, cgst: 44100, sgst: 44100, igst: 0, total: 578200 });
    const q2 = await salesApi.createQuote({ customerId: 'C-02', lines: [blackLine()] });
    const v2 = await salesApi.quoteView(q2.id);
    expect(v2.totals).toMatchObject({ cgst: 0, sgst: 0, igst: 88200, total: 578200 });
    expect(v2.lines[0]).toMatchObject({ hsn: '5503', gstRate: 18, amount: 490000 });
  });

  it('TC-S71-07 on PLM an MTO bag line needs the bag spec; an MTS line does not keep one', async () => {
    asRole('SD', 'PLM');
    await expect(salesApi.createQuote({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4 }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(salesApi.createQuote({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4, bagSpec: { ...BAG, artworkRef: '' } }] })).rejects.toMatchObject({ message: expect.stringMatching(/artworkRef/) });
    const q = await salesApi.createQuote({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4, bagSpec: BAG }, { itemId: 'SUGAR_BAG_50', qty: 1000, rate: 7.1, bagSpec: BAG }] });
    expect(q.quoteNo).toBe('PLM/QT/26-27/0001');
    expect(q.lines[0].bagSpec).toEqual(BAG);
    expect(q.lines[1].bagSpec).toBeUndefined();
  });

  it('only a draft can be edited', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-01', lines: [blackLine()] });
    const u = await salesApi.updateQuote(q.id, { customerId: 'C-02', lines: [blackLine({ qty: 100 })] });
    expect(u.customerId).toBe('C-02');
    await salesApi.markSent(q.id);
    await expect(salesApi.updateQuote(q.id, { customerId: 'C-02', lines: [blackLine()] })).rejects.toBeInstanceOf(InvalidTransitionError);
  });
});

describe('S-72 sales order + discount approval', () => {
  it('TC-S72-01 convertQuoteToSO copies lines and bag specs and links the quote', async () => {
    const q = await acceptedQuote([blackLine({ discountPct: 2 }), blackLine({ gradeId: 'HOLLOW', qty: 1000, rate: 112 })]);
    const so = await salesApi.convertQuote(q.id);
    expect(so.soNo).toBe('PLX/SO/26-27/0001');
    expect(so.quoteId).toBe(q.id);
    expect(so.lines.map((l) => [l.itemId, l.gradeId, l.qty, l.rate, l.discountPct, l.listRate])).toEqual(q.lines.map((l) => [l.itemId, l.gradeId, l.qty, l.rate, l.discountPct, l.listRate]));
    expect(so.lines[0].dispatchedQty).toBe(0);
    expect((await salesApi.quote(q.id)).soId).toBe(so.id);
    await expect(salesApi.convertQuote(q.id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('TC-S72-01 bag specs are copied (PLM)', async () => {
    asRole('SD', 'PLM');
    const q = await salesApi.createQuote({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4, bagSpec: BAG }] });
    await salesApi.markAccepted(q.id);
    const so = await salesApi.convertQuote(q.id);
    expect(so.lines[0].bagSpec).toEqual(BAG);
  });

  it('TC-S72-02 converting a quote that is not accepted throws', async () => {
    const q = await salesApi.createQuote({ customerId: 'C-01', lines: [blackLine()] });
    await expect(salesApi.convertQuote(q.id)).rejects.toBeInstanceOf(InvalidTransitionError);
    await salesApi.markSent(q.id);
    await expect(salesApi.convertQuote(q.id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('TC-S72-03 / TC-S72-07 a direct SO with no quote and no deep discount is CONFIRMED with no approval', async () => {
    const confirmed = vi.fn();
    const off = on('so.confirmed', confirmed);
    const so = await salesApi.createOrder({ customerId: 'C-02', lines: [blackLine({ rate: 95.06 })] }); // 3.0% below 98
    off();
    expect(so.status).toBe('CONFIRMED');
    expect(so.quoteId).toBeUndefined();
    expect(so.dueDate).toBe('2026-12-30');
    expect(await api.approvals.list()).toHaveLength(0);
    expect(confirmed).toHaveBeenCalledWith({ soId: so.id });
  });

  it('TC-S72-06 one offending line → PENDING_APPROVAL with ONE SALES_DISCOUNT item showing list vs offered', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [blackLine({ discountPct: 5 }), blackLine({ gradeId: 'HOLLOW', qty: 1000, rate: 112 }), blackLine({ gradeId: 'SOLID_WHITE', qty: 2000, rate: 100 })] });
    expect(so.status).toBe('PENDING_APPROVAL');
    asRole('PH');
    const items = await api.approvals.list({ status: 'PENDING' });
    expect(items).toHaveLength(1);
    const ap = items[0];
    expect(ap).toMatchObject({ type: 'SALES_DISCOUNT', refType: 'SO', refId: so.id, refNo: so.soNo, raisedBy: 'SD', keyValueKind: 'INR' });
    expect(so.approvalId).toBe(ap.id);
    const p = ap.payload as DiscountPayload;
    expect(p.thresholdPct).toBe(3);
    const off = p.lines.filter((l) => l.needsApproval);
    expect(off.map((l) => [l.label, l.listRate, l.offeredRate, l.discountPct])).toEqual([
      ['rPSF fibre — Solid Black', 98, 93.1, 5],
      ['rPSF fibre — Solid White / Off-White', 106, 100, 5.66],
    ]);
    // ₹ foregone: 4.9 × 5000 + 6 × 2000
    expect(ap.keyValue).toBe(36500);
    expect(ap.originalValues).toEqual({ 'L1 · rPSF fibre — Solid Black': 93.1, 'L3 · rPSF fibre — Solid White / Off-White': 100 });
  });

  it('TC-S72-08 PH approves → SO CONFIRMED and so.confirmed is emitted', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [blackLine({ discountPct: 5 })] });
    const confirmed = vi.fn();
    const off = on('so.confirmed', confirmed);
    asRole('PH');
    await api.approvals.approve(so.approvalId!);
    off();
    expect((await salesApi.order(so.id)).status).toBe('CONFIRMED');
    expect(confirmed).toHaveBeenCalledWith({ soId: so.id });
  });

  it('TC-S72-08 PH approves with a counter rate → the line rate is replaced', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [blackLine({ discountPct: 5 })] });
    asRole('PH');
    await api.approvals.approve(so.approvalId!, { finalValues: { 'L1 · rPSF fibre — Solid Black': 95.5 } });
    const after = await salesApi.order(so.id);
    expect(after.status).toBe('CONFIRMED');
    expect(after.lines[0]).toMatchObject({ rate: 95.5, discountPct: 0, listRate: 98 });
    expect((await api.approvals.get(so.approvalId!)).finalValues).toEqual({ 'L1 · rPSF fibre — Solid Black': 95.5 });
  });

  it('TC-S72-09 PH rejects with "Margin too low" → SO DRAFT with the reason; it can be resubmitted', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [blackLine({ discountPct: 5 })] });
    asRole('PH');
    await api.approvals.reject(so.approvalId!, 'Margin too low');
    const after = await salesApi.order(so.id);
    expect(after.status).toBe('DRAFT');
    expect(after.rejectionReason).toBe('Margin too low');
    expect((await salesApi.orderView(so.id)).approval?.reason).toBe('Margin too low');
    asRole('SD');
    const again = await salesApi.resubmitOrder(so.id, { lines: [blackLine({ discountPct: 1 })] });
    expect(again.status).toBe('CONFIRMED');
    expect(again.rejectionReason).toBeUndefined();
  });

  it('TC-S72-10 a confirmed SO with an MTO line on PLM emits so.confirmed (production hook); nothing fails without a listener', async () => {
    asRole('SD', 'PLM');
    const createFromSO = vi.fn();
    const off = on('so.confirmed', createFromSO);
    const so = await salesApi.createOrder({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 20000, rate: 6.4, bagSpec: BAG }] });
    off();
    expect(so.status).toBe('CONFIRMED');
    expect(createFromSO).toHaveBeenCalledWith({ soId: so.id });
    const so2 = await salesApi.createOrder({ customerId: 'CM-01', lines: [{ itemId: 'CEMENT_BAG_50_PRINTED', qty: 100, rate: 6.4, bagSpec: BAG }] });
    expect(so2.status).toBe('CONFIRMED');
  });

  it('TC-S72-11 plant threshold 5%: 4% off no longer needs approval', async () => {
    asRole('PH');
    await api.masters.updateSettings({ discountThresholdPct: 5 });
    asRole('SD');
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [blackLine({ rate: 94.08 })] }); // 4% below 98
    expect(so.status).toBe('CONFIRMED');
  });

  it('a manual rate with no list rate never needs approval', async () => {
    const so = await salesApi.createOrder({ customerId: 'C-01', lines: [{ itemId: 'RPSF', gradeId: 'ANTIBACTERIAL', qty: 10, rate: 1, listRate: null }] });
    expect(so.status).toBe('CONFIRMED');
  });
});
