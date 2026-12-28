import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { asRole, freezeTime, loadFixture } from '@/test/helpers';
import { loadFixture as loadRaw } from '@/data/fixtures';
import { getDb, useAppStore } from '@/store/db';
import { addDays, shiftFor, shiftWindow, today } from '@/lib/time';
import { getStock } from '@/lib/stock';
import { lowStock } from '@/modules/inventory/service';
import { listProductionOrders } from '@/modules/packaging/pro.service';
import { toPending } from '@/modules/procurement/__tests__/flow';
import { BRAND_DENYLIST, findBrands } from '../denylist';
import { LIVE_MACHINES } from '../seed';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function wl2SevenDayYield() {
  const t = today();
  const logs = Object.values(getDb().shiftLogs).filter((l) => l.machineId === 'PLX-HW-02' && l.date >= addDays(t, -7) && l.date < t);
  return (sum(logs.map((l) => l.output.kg)) / sum(logs.map((l) => l.input.kg))) * 100;
}

describe('S-B0 demo-ready seed', () => {
  it('TC-SB0-01 Wash Line 2 7-day yield is at least 3 points below its target', () => {
    loadFixture('demo');
    const target = getDb().machines['PLX-HW-02'].targetYield;
    expect(wl2SevenDayYield()).toBeLessThanOrEqual(target - 3);
  });

  it('TC-SB0-02 Clear PET bales cover is between 1.7 and 1.9 days', () => {
    loadFixture('demo');
    const r = lowStock({ includeAll: true }).find((x) => x.itemId === 'PET_BALES' && x.gradeId === 'CLEAR')!;
    expect(r.daysOfCover).toBeGreaterThanOrEqual(1.7);
    expect(r.daysOfCover).toBeLessThanOrEqual(1.9);
    expect(getStock({ itemId: 'PET_BALES', gradeId: 'CLEAR', zoneId: 'PLX-BALE_YARD' })).toBe(90000);
  });

  it('TC-SB0-03 Gupta Traders, Rudrapur exists and has no truck inside (it arrives in step 2)', async () => {
    loadFixture('demo');
    const gupta = Object.values(getDb().parties).find((p) => p.name === 'Gupta Traders' && p.town === 'Rudrapur')!;
    expect(gupta).toBeDefined();
    const inside = await api.gate.insideScrap();
    expect(JSON.stringify(inside)).not.toContain('Gupta');
    const open = Object.values(getDb().scrapReceipts).filter((r) => r.dealerId === gupta.id && ['AT_GATE', 'WEIGHED_GROSS', 'UNLOADED', 'WEIGHED_TARE'].includes(r.status));
    expect(open).toHaveLength(0);
  });

  it('TC-SB0-04 PLM has a confirmed printed-cement-bag SO awaiting production, with its PRO', () => {
    loadFixture('demo', { plant: 'PLM', role: 'PH' });
    const cement = listProductionOrders().find((p) => p.itemId === 'CEMENT_BAG_50_PRINTED')!;
    expect(cement).toBeDefined();
    expect(['PLANNED', 'IN_PROGRESS']).toContain(cement.status);
    const so = getDb().salesOrders[cement.soId];
    expect(['CONFIRMED', 'IN_PRODUCTION']).toContain(so.status);
    expect(listProductionOrders().some((p) => p.status === 'PLANNED')).toBe(true);
  });

  it('TC-SB0-05 the PLX Scrap Yard holds labels/caps', () => {
    loadFixture('demo');
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: 'PLX-SCRAP_YARD' })).toBeGreaterThan(0);
  });

  it('TC-SB0-06 the Plant Head inbox holds a pending item of every approval type', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const pending = await api.approvals.list({ status: 'PENDING' });
    const types = new Set(pending.map((a) => a.type));
    for (const t of ['SCRAP_RATE', 'SALES_DISCOUNT', 'GATE_PASS']) expect(types.has(t)).toBe(true);
    asRole('PH', 'PLM');
    expect(await api.approvals.pendingCount()).toBeGreaterThan(0);
  });

  it('TC-SB0-07 dates are relative: history ends yesterday and today only has shifts that have started', () => {
    for (const iso of ['2026-12-23T10:00:00+05:30', '2027-03-15T10:00:00+05:30', '2027-03-15T16:30:00+05:30']) {
      freezeTime(iso);
      loadFixture('demo');
      const t = today();
      const logs = Object.values(getDb().shiftLogs);
      const history = logs.filter((l) => l.date < t);
      expect(history.reduce((a, l) => (l.date > a ? l.date : a), '')).toBe(addDays(t, -1));
      expect(history.reduce((a, l) => (l.date < a ? l.date : a), '9999')).toBe(addDays(t, -30));
      const todays = logs.filter((l) => l.date === t);
      expect(todays.length).toBeGreaterThan(0);
      for (const l of todays) expect(shiftWindow(t, l.shift).start.getTime()).toBeLessThanOrEqual(Date.now());
      expect(logs.every((l) => l.date <= t)).toBe(true);
      expect(logs.every((l) => new Date(l.createdAt).getTime() <= Date.now())).toBe(true);
      // The lines the presenter logs live are still open in the current shift.
      const { shift } = shiftFor();
      for (const id of [...LIVE_MACHINES.PLX, ...LIVE_MACHINES.PLM]) expect(todays.some((l) => l.machineId === id && l.shift === shift)).toBe(false);
    }
  });

  it('TC-SB0-07b the dashboard opens on live Today numbers in both plants with a balanced yield', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const plx = await api.dashboard.kpis();
    expect(plx.fellBack).toBe(false);
    expect(plx.period.kind).toBe('TODAY');
    expect(plx.current.inputMt).toBeGreaterThan(0);
    expect(plx.current.yieldPct!).toBeLessThan(plx.targets.yieldPct!); // under target: amber / red
    asRole('PH', 'PLM');
    const plm = await api.dashboard.kpis();
    expect(plm.fellBack).toBe(false);
    const mtd = await api.dashboard.kpis('MTD');
    expect(mtd.current.yieldPct!).toBeGreaterThan(80);
    expect(mtd.current.yieldPct!).toBeLessThan(99);
  });

  it('TC-SB0-08 Reset demo data completes in under 1,000 ms', () => {
    loadRaw('demo'); // warm-up (module init)
    const t0 = performance.now();
    api.session.resetDemo();
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(getDb().meta.fixture).toBe('demo');
  });

  it('TC-SB0-08b the whole demo store stays under 3 MB of localStorage', () => {
    loadFixture('demo');
    const persisted = JSON.stringify({ state: { db: useAppStore.getState().db, session: useAppStore.getState().session }, version: 1 });
    expect(persisted.length).toBeLessThan(3 * 1024 * 1024);
  });

  it('TC-SB0-09 running steps 2–5 then Reset gives back the exact seeded state', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const fresh = JSON.stringify(getDb());
    asRole('GS', 'PLX');
    const { approvalId } = await (async () => {
      asRole('PH', 'PLX'); // PH may run every step of the flow
      return toPending({ dealerId: 'D-01' });
    })();
    await api.procurement.approveScrapRate(approvalId);
    expect(Object.values(getDb().grns).length).toBeGreaterThan(Object.values(JSON.parse(fresh).grns).length);
    api.session.resetDemo();
    expect(JSON.stringify(getDb())).toBe(fresh);
  });

  it('TC-SB0-11 deterministic: two loads at the same clock are identical', () => {
    loadFixture('demo');
    const a = JSON.stringify(getDb());
    loadFixture('demo');
    expect(JSON.stringify(getDb())).toBe(a);
  });

  it('TC-SB0-12 no real brand names anywhere in the demo data', () => {
    expect(findBrands('Supplied to Asian Paints Ltd')).toEqual(['Asian Paints']);
    expect(findBrands('Himalaya Cement Works')).toEqual([]);
    loadFixture('demo');
    expect(BRAND_DENYLIST.length).toBeGreaterThan(20);
    expect(findBrands(getDb())).toEqual([]);
  });

  it('TC-SB0-13 no empty lists: quotes, discount SO, PLM dispatch + invoice, zone transfers', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const quotes = await api.sales.quotes();
    expect(quotes.length).toBeGreaterThanOrEqual(3);
    expect(new Set(quotes.map((q: { status: string }) => q.status)).size).toBeGreaterThanOrEqual(3);
    expect(Object.values(getDb().salesOrders).some((s) => s.plant === 'PLX' && s.status === 'PENDING_APPROVAL')).toBe(true);
    expect(Object.values(getDb().zoneTransfers).length).toBeGreaterThan(0);
    asRole('PH', 'PLM');
    expect((await api.sales.dispatches()).length).toBeGreaterThan(0);
    expect((await api.sales.invoices()).rows.length).toBeGreaterThan(0);
    expect((await api.sales.quotes()).length).toBeGreaterThan(0);
  });
});
