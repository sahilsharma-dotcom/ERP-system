import { api } from '@/api';
import { loadFreshStart } from '@/data/fixtures';
import { addDays, today } from '@/lib/time';
import { asRole, loadFixture } from '@/test/helpers';
import { summarise } from '../logic.summary';
import type { WeighSlip } from '../types';
import { withWeights } from '../scrapFlow';

const slip = (p: Partial<WeighSlip>): WeighSlip => ({
  id: 'ws_x', plant: 'PLX', slipNo: 'X', vehicleNo: 'UK06AB1234', purpose: 'SCRAP_INWARD', firstWeight: 18000, firstAt: '2026-12-20T05:00:00Z', firstBy: 'WB',
  status: 'COMPLETE', date: '2026-12-20', gross: 18000, tare: 6000, net: 12000, ...p,
});

describe('MP-15 weighbridge summary logic', () => {
  it('TC-MP15-01 counts complete slips and net kg per purpose per day, newest day first, with totals and inbound/outbound', () => {
    const s = summarise([
      slip({ id: 'a' }),
      slip({ id: 'b', net: 8000 }),
      slip({ id: 'c', purpose: 'SALES_DISPATCH', net: 3000 }),
      slip({ id: 'd', date: '2026-12-21', purpose: 'OTHER', net: 5000 }),
      slip({ id: 'e', date: '2026-12-21', status: 'OPEN', net: undefined }),
      slip({ id: 'f', date: '2026-12-10' }),
    ], '2026-12-15', '2026-12-22');
    expect(s.days.map((d) => d.date)).toEqual(['2026-12-21', '2026-12-20']);
    const d20 = s.days[1];
    expect(d20.byPurpose.SCRAP_INWARD).toEqual({ trucks: 2, netKg: 20000 });
    expect(d20.byPurpose.SALES_DISPATCH).toEqual({ trucks: 1, netKg: 3000 });
    expect(d20.byPurpose.RM_INWARD).toEqual({ trucks: 0, netKg: 0 });
    expect(d20.total).toEqual({ trucks: 3, netKg: 23000 });
    expect(s.total).toEqual({ trucks: 4, netKg: 28000 });
    expect(s.totals.OTHER).toEqual({ trucks: 1, netKg: 5000 });
    expect(s.inbound).toEqual({ trucks: 2, netKg: 20000 });
    expect(s.outbound).toEqual({ trucks: 1, netKg: 3000 });
    expect(s.open).toBe(1);
  });
});

describe('MP-15 api.weighbridge.summary', () => {
  beforeEach(() => asRole('PH'));

  it('TC-MP15-02 summary for a date range and drill-down to the slips behind a cell', async () => {
    asRole('WB');
    const a = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'SALES_DISPATCH', firstWeight: 7100 });
    await api.weighbridge.recordSecond(a.id, 21350);
    const b = await api.weighbridge.start({ vehicleNo: 'UK06AB5678', purpose: 'RM_INWARD', firstWeight: 18000 });
    await api.weighbridge.recordSecond(b.id, 6000);
    asRole('PH');
    const t = today();
    const s = await api.weighbridge.summary({ from: addDays(t, -6), to: t });
    expect(s.days).toHaveLength(1);
    expect(s.days[0]).toMatchObject({ date: t, total: { trucks: 2, netKg: 26250 } });
    expect(s.days[0].byPurpose.SALES_DISPATCH).toEqual({ trucks: 1, netKg: 14250 });
    const drill = await api.weighbridge.summarySlips({ from: t, to: t, purpose: 'RM_INWARD' });
    expect(drill.map((x) => x.vehicleNo)).toEqual(['UK06AB5678']);
    expect((await api.weighbridge.summarySlips({ from: t, to: t })).length).toBe(2);
    expect((await api.weighbridge.summary({ from: addDays(t, -10), to: addDays(t, -1) })).days).toEqual([]);
  });

  it('TC-MP15-03 summary follows the active plant', async () => {
    asRole('WB', 'PLM');
    const a = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'OTHER', firstWeight: 7100 });
    await api.weighbridge.recordSecond(a.id, 12000);
    asRole('PH', 'PLX');
    expect((await api.weighbridge.summary({ from: today(), to: today() })).total.trucks).toBe(0);
    asRole('PH', 'PLM');
    expect((await api.weighbridge.summary({ from: today(), to: today() })).total.trucks).toBe(1);
  });
});

describe('MP-15 demo weigh slips', () => {
  it('TC-MP15-10 every demo Scrap receipt with a weight and every Dispatch has a linked slip whose net matches', async () => {
    loadFixture('demo');
    const { getDb } = await import('@/store/db');
    const db = getDb();
    const slips = Object.values(db.weighSlips ?? {});
    const of = (type: string, id: string) => slips.filter((s) => s.doc?.type === type && s.doc.id === id);
    // Ticket 13: a receipt's weights are read from its slip (withWeights).
    const receipts = Object.values(db.scrapReceipts).map((r) => withWeights(r, db)).filter((r) => r.gross !== undefined);
    expect(receipts.length).toBeGreaterThan(50);
    for (const r of receipts) {
      const [s, ...more] = of('SCRAP_RECEIPT', r.id);
      expect(more).toHaveLength(0);
      expect(s, r.receiptNo).toBeDefined();
      expect(s.plant).toBe(r.plant);
      expect(s.slipNo).toBe(r.weighSlipNo);
      expect(s.slipNo).toMatch(/\/WBS\//);
      expect(s.purpose).toBe('SCRAP_INWARD');
      if (r.tare !== undefined) expect(s).toMatchObject({ status: 'COMPLETE', gross: r.gross, tare: r.tare, net: r.net });
      else expect(s).toMatchObject({ status: 'OPEN', firstWeight: r.gross });
    }
    const dispatches = Object.values(db.dispatches);
    expect(dispatches.length).toBeGreaterThan(2);
    for (const d of dispatches) {
      const [s, ...more] = of('DISPATCH', d.id);
      expect(more).toHaveLength(0);
      expect(s, d.dnNo).toBeDefined();
      expect(s).toMatchObject({ plant: d.plant, purpose: 'SALES_DISPATCH', status: 'COMPLETE', net: d.net, gross: d.gross, tare: d.tare, gatePassId: d.gatePassId, partyId: d.customerId });
    }
    // slip numbers are unique
    expect(new Set(slips.map((s) => s.slipNo)).size).toBe(slips.length);
  });

  it('TC-MP15-11 demo has a few third-party weighings with a fee, and the summary has inbound and outbound tonnage', async () => {
    loadFixture('demo');
    asRole('PH', 'PLX');
    const t = today();
    const s = await api.weighbridge.summary({ from: addDays(t, -29), to: t });
    expect(s.totals.OTHER.trucks).toBeGreaterThanOrEqual(2);
    expect(s.inbound.netKg).toBeGreaterThan(0);
    expect(s.outbound.netKg).toBeGreaterThan(0);
    const others = await api.weighbridge.summarySlips({ from: addDays(t, -29), to: t, purpose: 'OTHER' });
    expect(others.every((x) => x.fee !== undefined && x.partyName && !x.doc)).toBe(true);
    asRole('PH', 'PLM');
    const m = await api.weighbridge.summary({ from: addDays(t, -29), to: t });
    expect(m.totals.SALES_DISPATCH.trucks).toBeGreaterThanOrEqual(1);
    expect(m.totals.OTHER.trucks).toBeGreaterThanOrEqual(1);
  });

  it('TC-MP15-12 a demo receipt still at the weighbridge completes its seeded slip when the tare is captured', async () => {
    loadFixture('demo');
    asRole('WB', 'PLX');
    const { getDb } = await import('@/store/db');
    const r = withWeights(Object.values(getDb().scrapReceipts).find((x) => x.status === 'UNLOADED')!);
    await api.procurement.recordTare(r.id, 6400);
    const s = await api.weighbridge.slipFor('SCRAP_RECEIPT', r.id);
    expect(s).toMatchObject({ status: 'COMPLETE', gross: r.gross, tare: 6400, net: r.gross! - 6400 });
  });

  it('TC-MP15-20 fresh start shows an empty register and summary that work', async () => {
    loadFixture('demo');
    loadFreshStart();
    asRole('WB');
    expect(await api.weighbridge.register()).toEqual([]);
    expect((await api.weighbridge.summary({ from: addDays(today(), -29), to: today() })).days).toEqual([]);
    const a = await api.weighbridge.start({ vehicleNo: 'UK06AB1234', purpose: 'OTHER', firstWeight: 7100 });
    expect(a.slipNo).toBe('PLX/WBS/26-27/0001');
    await api.weighbridge.recordSecond(a.id, 12000);
    asRole('PH');
    expect((await api.weighbridge.summary({ from: today(), to: today() })).total).toEqual({ trucks: 1, netKg: 4900 });
  });
});
