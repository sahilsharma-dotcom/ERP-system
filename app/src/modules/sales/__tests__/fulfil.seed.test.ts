import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { getStock } from '@/lib/stock';
import { asRole, loadFixture } from '@/test/helpers';

describe('fulfilment seeds', () => {
  it('sales fixture: scrap buyers and Scrap Yard stock, no fulfilment documents (TC numbering starts at 0001)', async () => {
    loadFixture('sales', { plant: 'PLX', role: 'SK' });
    expect((await api.sales.scrapBuyers()).length).toBe(3);
    expect(getStock({ itemId: 'SCRAP_LABELS_CAPS', zoneId: 'PLX-SCRAP_YARD' })).toBe(3450);
    expect(await api.sales.scrapSales()).toHaveLength(0);
    asRole('SD');
    expect(await api.sales.dispatches()).toHaveLength(0);
  });

  it('demo fixture: historical dispatches, invoices and scrap sales so lists are not empty', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const dn = await api.sales.dispatches();
    expect(dn.length).toBeGreaterThanOrEqual(3);
    expect(dn.some((d) => !d.invoiceId)).toBe(true);
    const inv = await api.sales.invoices();
    expect(inv.rows.some((r) => r.kind === 'TAX')).toBe(true);
    expect(inv.rows.some((r) => r.kind === 'SCRAP')).toBe(true);
    expect((await api.sales.scrapSales()).map((s) => s.status).sort()).toEqual(['CLOSED', 'PENDING_APPROVAL']);
    expect(await api.sales.scrapRevenueMTD()).toBe(15750);
    expect((await api.sales.dispatchPlan()).length).toBeGreaterThan(0);
    expect((await api.approvals.list({ status: 'PENDING', type: 'GATE_PASS' })).some((a) => a.title.startsWith('Scrap sale'))).toBe(true);
  });
});
