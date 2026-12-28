import { getDb } from '@/store/db';
import { asRole } from '@/test/helpers';
import { getStock } from '@/lib/stock';
import { createParty } from '@/modules/masters/parties.service';
import { qcQueue } from '@/modules/quality/service';
import { convertPRtoPO, createGrn, createPR } from '../purchasing.service';
import { decideRmQc, rmQcQueue } from '../rmQc.service';

function grn6000() {
  asRole('PO', 'PLM');
  const s = createParty({ type: 'supplier', kind: 'RM_SUPPLIER', name: 'Kumaon Polymers', town: 'Rudrapur', gstRegistered: false });
  const pr = createPR({ itemId: 'PP_RAFFIA', qty: 10000, requiredBy: '2026-12-30' });
  const po = convertPRtoPO(pr.id, { supplierId: s.id, rate: 98.5, gstRate: 18 });
  asRole('SK', 'PLM');
  return createGrn({ poId: po.id, lines: [{ itemId: 'PP_RAFFIA', qty: 6000 }] });
}

describe('S-31 QC on purchased raw material', () => {
  it('TC-S31-01 (U) a QC-pending GRN is in the raw-material queue, not the lots queue', () => {
    const g = grn6000();
    asRole('QC', 'PLM');
    expect(rmQcQueue().map((r) => r.id)).toEqual([g.id]);
    expect(qcQueue()).toHaveLength(0);
  });

  it('TC-S31-02 stock of a QC-pending GRN is excluded from available stock', () => {
    grn6000();
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE' })).toBe(6000);
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE', available: true })).toBe(0);
  });

  it('TC-S31-03 PASS makes the RM Store stock available', () => {
    const g = grn6000();
    asRole('QC', 'PLM');
    const after = decideRmQc(g.id, 'PASS');
    expect(after.qcStatus).toBe('PASSED');
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE', available: true })).toBe(6000);
    expect(rmQcQueue()).toHaveLength(0);
    expect(getDb().lots[g.lines[0].lotId!].qcHistory).toHaveLength(1);
  });

  it('TC-S31-04 FAIL marks lines REJECTED_RETURN; stock stays unavailable; nothing else moves', () => {
    const g = grn6000();
    const moves = Object.keys(getDb().stockMovements).length;
    asRole('QC', 'PLM');
    expect(() => decideRmQc(g.id, 'FAIL', '')).toThrow(/remark/i);
    const after = decideRmQc(g.id, 'FAIL', 'MFI out of range');
    expect(after.qcStatus).toBe('FAILED');
    expect(after.lines.every((l) => l.status === 'REJECTED_RETURN')).toBe(true);
    expect(getStock({ itemId: 'PP_RAFFIA', zoneId: 'PLM-RM_STORE', available: true })).toBe(0);
    expect(Object.keys(getDb().stockMovements)).toHaveLength(moves);
    expect(() => decideRmQc(g.id, 'PASS')).toThrow(/final/i);
  });

  it('only QC / PH decide', () => {
    const g = grn6000();
    asRole('SK', 'PLM');
    expect(() => decideRmQc(g.id, 'PASS')).toThrow(/role/i);
  });
});
