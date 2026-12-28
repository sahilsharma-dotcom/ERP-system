import { salesApi } from '../api';
import { priceForIn } from '../customers.service';
import { loadFixture, asRole } from '@/test/helpers';
import { ForbiddenError, ValidationError } from '@/lib/errors';
import type { PriceListEntry } from '@/types';

const addr = { line1: 'Plot 4, Industrial Estate', city: 'Bareilly', stateCode: '09', pincode: '243001' };

describe('S-70 customers + price list', () => {
  it('TC-S70-01 (api) state is derived from the GSTIN; shipping copies billing when same', async () => {
    const c = await salesApi.createCustomer({ name: 'Test Agro Ltd', gstin: '09AAACK1234L1Z2', billingAddress: { ...addr, stateCode: '05' }, shippingSameAsBilling: true, paymentTermsDays: 30 });
    expect(c.stateCode).toBe('09');
    expect(c.gstRegistered).toBe(true);
    expect(c.billingAddress?.stateCode).toBe('09');
    expect(c.shippingAddress).toEqual(c.billingAddress);
    expect(c.type).toBe('customer');
    expect(c.kind).toBe('CUSTOMER');
    expect((await salesApi.customers()).map((x) => x.name)).toContain('Test Agro Ltd');
  });

  it('TC-S70-02 (api) an invalid GSTIN is rejected', async () => {
    await expect(salesApi.createCustomer({ name: 'Bad', gstin: '09AAACK1234', billingAddress: addr, shippingSameAsBilling: true })).rejects.toBeInstanceOf(ValidationError);
  });

  it('TC-S70-03 (api) a separate shipping address is kept', async () => {
    const ship = { line1: 'Depot 2', city: 'Jaipur', stateCode: '08' };
    const c = await salesApi.createCustomer({ name: 'Two Address Co', billingAddress: addr, shippingSameAsBilling: false, shippingAddress: ship });
    expect(c.shippingAddress).toEqual(ship);
    expect(c.stateCode).toBe('09');
    expect(c.gstRegistered).toBe(false);
  });

  it('TC-S70-04 priceFor picks the latest rate effective on the date', async () => {
    await salesApi.addPrice({ itemId: 'RPSF', gradeId: 'SOLID_BLACK', uom: 'kg', rate: 95, effectiveFrom: '2026-12-01' });
    await salesApi.addPrice({ itemId: 'RPSF', gradeId: 'SOLID_BLACK', uom: 'kg', rate: 98, effectiveFrom: '2026-12-20' });
    expect(await salesApi.priceFor('RPSF', 'SOLID_BLACK', '2026-12-15')).toBe(95);
    expect(await salesApi.priceFor('RPSF', 'SOLID_BLACK', '2026-12-23')).toBe(98);
    expect(await salesApi.priceFor('RPSF', 'SOLID_BLACK', '2026-12-20')).toBe(98);
  });

  it('TC-S70-05 priceFor with no rate effective yet is null', async () => {
    await salesApi.addPrice({ itemId: 'RPSF', gradeId: 'HOLLOW', uom: 'kg', rate: 110, effectiveFrom: '2026-12-30' });
    expect(await salesApi.priceFor('RPSF', 'HOLLOW', '2026-12-23')).toBeNull();
    expect(await salesApi.priceFor('RPSF', 'ANTIBACTERIAL', '2026-12-23')).toBeNull();
  });

  it('TC-S70-05 an item-level rate (no grade) is the fallback for any grade', () => {
    const e = (rate: number, gradeId?: string): PriceListEntry => ({ id: String(rate), plant: 'PLX', itemId: 'RPSF', gradeId, uom: 'kg', rate, effectiveFrom: '2026-12-01' });
    expect(priceForIn([e(90), e(99, 'HOLLOW')], 'RPSF', 'HOLLOW', '2026-12-23')).toBe(99);
    expect(priceForIn([e(90), e(99, 'HOLLOW')], 'RPSF', 'SOLID_BLACK', '2026-12-23')).toBe(90);
  });

  it('TC-S70-02 price list validation and role', async () => {
    await expect(salesApi.addPrice({ itemId: 'RPSF', gradeId: 'HOLLOW', uom: 'kg', rate: 0, effectiveFrom: '2026-12-01' })).rejects.toBeInstanceOf(ValidationError);
    asRole('GS');
    await expect(salesApi.addPrice({ itemId: 'RPSF', uom: 'kg', rate: 10, effectiveFrom: '2026-12-01' })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('TC-S70-06 fixture: 10 customers per plant across ≥ 2 states, intra- and inter-state', async () => {
    loadFixture('sales');
    for (const plant of ['PLX', 'PLM'] as const) {
      asRole('SD', plant);
      const cs = await salesApi.customers();
      expect(cs).toHaveLength(10);
      const states = new Set(cs.map((c) => c.shippingAddress?.stateCode ?? c.stateCode));
      expect(states.size).toBeGreaterThanOrEqual(2);
      expect(cs.some((c) => c.stateCode === '05')).toBe(true);
      expect(cs.some((c) => c.stateCode !== '05')).toBe(true);
      expect((await salesApi.priceList()).length).toBeGreaterThan(0);
    }
    asRole('SD', 'PLX');
    const c01 = await salesApi.customer('C-01');
    expect(c01.name).toBe('Himalaya Cement Works');
    expect(c01.stateCode).toBe('05');
    const c02 = await salesApi.customer('C-02');
    expect(c02.name).toBe('Kisan Fertilisers Ltd');
    expect(c02.stateCode).toBe('09');
    expect(await salesApi.priceFor('RPSF', 'SOLID_BLACK')).toBe(98);
  });

  it('TC-S70-07 brand guard: no fixture customer matches a real brand', async () => {
    loadFixture('sales');
    const DENY = ['asian paints', 'iffco', 'reliance', 'pepsico', 'ultratech', 'ambuja', 'acc ', 'shree cement', 'dalmia', 'birla', 'tata', 'adani', 'coromandel', 'chambal', 'nfl', 'dabur', 'itc', 'hindustan unilever', 'nestle', 'britannia', 'raymond', 'arvind', 'welspun', 'trident', 'vardhman', 'jk cement', 'ramco'];
    for (const plant of ['PLX', 'PLM'] as const) {
      asRole('SD', plant);
      for (const c of await salesApi.customers()) {
        const n = ` ${c.name.toLowerCase()} `;
        for (const d of DENY) expect(n.includes(d.trim().length <= 4 ? ` ${d.trim()} ` : d), `${c.name} matches ${d}`).toBe(false);
      }
    }
  });

  it('TC-S70-06 fixture: QC-passed FG lots in the FG Godown', async () => {
    loadFixture('sales');
    asRole('SD', 'PLX');
    const stock = await salesApi.fgStock();
    expect(stock.find((s) => s.gradeId === 'SOLID_BLACK')!.qty).toBeGreaterThan(10000);
  });
});
