import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as stock from '@/lib/stock';
import { getDb } from '@/store/db';
import { inventoryApi } from '../api';
import { createZoneTransfer } from '../service';
import { openStock, standardZones } from './testStock';

describe('S-40 / S-42 ledger wiring', () => {
  afterEach(() => vi.restoreAllMocks());

  it('TC-S40-08 architecture: stock screen numbers come only from api.inventory.*, which calls getStock', async () => {
    standardZones();
    const spy = vi.spyOn(stock, 'getStock');
    const zones = await inventoryApi.zones();
    expect(zones.find((z) => z.code === 'BALE_YARD')!.onHandKg).toBe(90000);
    expect(spy).toHaveBeenCalled();
    spy.mockClear();
    await inventoryApi.zoneStock({ zoneId: 'PLX-WIP' });
    expect(spy).toHaveBeenCalled();
    // Screens never touch the store, the ledger or the service directly.
    const dirs = ['../pages', '../components'].map((d) => path.resolve(__dirname, d));
    const files = dirs.flatMap((d) => readdirSync(d).map((f) => path.join(d, f))).filter((f) => f.endsWith('.tsx'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/from '@\/store|from '@\/lib\/stock'|from '\.\.\/service'/);
  });

  it('TC-S42-06 an injected failure on the 2nd movement rolls back the 1st (atomic)', () => {
    openStock([{ itemId: 'REUSABLE_PET', zone: 'WIP', qty: 1000 }]);
    const before = Object.keys(getDb().stockMovements).length;
    const real = stock.postStockMovement;
    vi.spyOn(stock, 'postStockMovement').mockImplementation((i) => {
      if (i.refType === 'ZT' && i.qty > 0) throw new Error('injected failure');
      return real(i);
    });
    expect(() => createZoneTransfer({ itemId: 'REUSABLE_PET', fromZoneId: 'PLX-WIP', toZoneId: 'PLX-BALE_YARD', qty: 300 })).toThrow('injected failure');
    expect(Object.keys(getDb().stockMovements)).toHaveLength(before);
    expect(stock.getStock({ itemId: 'REUSABLE_PET', zoneId: 'PLX-WIP' })).toBe(1000);
    expect(Object.keys(getDb().zoneTransfers)).toHaveLength(0);
    expect(getDb().counters['doc:PLX/ZT/26-27']).toBeUndefined();
  });
});
