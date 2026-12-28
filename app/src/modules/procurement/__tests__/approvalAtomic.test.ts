import { api } from '@/api';
import { getDb, transact } from '@/store/db';
import { UnknownRefError } from '@/lib/stock';
import { dealersOnly, toPending } from './flow';

describe('S-15 atomic approval', () => {
  it('TC-S15-05 postStockMovement throwing on the 2nd grade rolls back PO, GRN and movements', async () => {
    dealersOnly();
    const { id, approvalId } = await toPending();
    // The ledger rejects the 2nd grade (GREEN) once its grade master is gone; Clear has already been posted by then.
    transact((db) => { delete db.grades.GREEN; });
    await expect(api.procurement.approveScrapRate(approvalId)).rejects.toBeInstanceOf(UnknownRefError);
    const db = getDb();
    expect(Object.keys(db.purchaseOrders)).toHaveLength(0);
    expect(Object.keys(db.grns)).toHaveLength(0);
    expect(Object.keys(db.stockMovements)).toHaveLength(0);
    expect(db.scrapReceipts[id].status).toBe('RATE_PENDING_APPROVAL');
    expect(db.approvals[approvalId].status).toBe('PENDING');
  });
});
