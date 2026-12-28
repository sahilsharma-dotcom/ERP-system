import { loadFixture } from '@/test/helpers';
import { getStock } from '@/lib/stock';
import { getDb } from '@/store/db';
import { lowStock } from '../service';

describe('inventory seed (production fixture)', () => {
  it('opens Stores consumables and spares with a few past material issues', () => {
    loadFixture('production');
    expect(getStock({ itemId: 'CONS_CAUSTIC', zoneId: 'PLX-STORES' })).toBe(1500);
    expect(getStock({ itemId: 'SPARE_GRINDER_BLADE', zoneId: 'PLX-STORES' })).toBe(6);
    const issues = Object.values(getDb().materialIssues);
    expect(issues.map((i) => i.miNo).sort()).toEqual(['PLX/MI/26-27/0001', 'PLX/MI/26-27/0002', 'PLX/MI/26-27/0003']);
    expect(lowStock().find((r) => r.itemId === 'CONS_CAUSTIC')).toMatchObject({ band: 'AMBER', flags: ['BELOW_MIN'] });
  });
});
