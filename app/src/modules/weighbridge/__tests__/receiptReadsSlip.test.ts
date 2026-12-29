import { api } from '@/api';
import { getDb, transact } from '@/store/db';
import { asRole, loadFixture } from '@/test/helpers';
import { dealersOnly, STD_SORT, toApproved, toTare, toUnloaded } from '@/modules/procurement/__tests__/flow';
import { receiptSlip } from '@/modules/weighbridge/scrapFlow';
import type { ScrapRatePayload } from '@/modules/procurement/service';

const WEIGHT_KEYS = ['gross', 'grossAt', 'tare', 'tareAt', 'net', 'weighSlipNo'];
/** djb2 over the JSON: a compact fingerprint of a whole api result. */
const hash = (v: unknown): number => [...JSON.stringify(v)].reduce((h, c) => ((h * 33) ^ c.charCodeAt(0)) >>> 0, 5381);
const storedKeys = (id: string) => Object.keys(getDb().scrapReceipts[id]);

/** Correct a receipt's slip by hand (stands in for a re-weighing), to prove readers follow the slip. */
function setSlipNet(receiptId: string, tare: number): void {
  transact((db) => {
    const s = receiptSlip(db, receiptId)!;
    Object.assign(s, { tare, secondWeight: tare, net: s.gross! - tare });
  });
}

describe('MP-13 Scrap receipt reads its weights from the weigh slip', () => {
  beforeEach(() => dealersOnly());

  it('TC-MP13-01 weighing stores gross/tare/net only on the slip; the receipt api reads them from it', async () => {
    const id = await toTare({ gross: 18450, tare: 6200 });
    expect(storedKeys(id)).not.toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^(${WEIGHT_KEYS.join('|')})$`))]));
    const slip = receiptSlip(getDb(), id)!;
    expect(slip).toMatchObject({ status: 'COMPLETE', gross: 18450, tare: 6200, net: 12250, slipNo: 'PLX/WBS/26-27/0001' });
    const r = (await api.procurement.receipt(id)).receipt;
    expect(r).toMatchObject({ gross: 18450, tare: 6200, net: 12250, weighSlipNo: slip.slipNo, grossAt: slip.grossAt, tareAt: slip.tareAt });
  });

  it('TC-MP13-02 an open slip gives the receipt its gross only; the queue shows it', async () => {
    const id = await toUnloaded({ gross: 18450 });
    const r = (await api.procurement.receipt(id)).receipt;
    expect(r.gross).toBe(18450);
    expect(r.tare).toBeUndefined();
    expect(r.net).toBeUndefined();
    asRole('WB');
    const q = await api.procurement.weighbridgeQueue();
    expect(q.awaitingTare[0]).toMatchObject({ id, gross: 18450, weighSlipNo: 'PLX/WBS/26-27/0001' });
  });

  it('TC-MP13-03 sorting checks its total against the slip net', async () => {
    const id = await toTare({ gross: 18450, tare: 6200 });
    setSlipNet(id, 6450); // net 12000
    asRole('PO');
    await expect(api.procurement.saveSorting(id, { ...STD_SORT, CLEAR: 8100 + 2000 })).rejects.toMatchObject({ code: 'VALIDATION' });
    const sorted = await api.procurement.saveSorting(id, { CLEAR: 7850, GREEN: 2400, BROWN: 0, MIXED: 1500, REJECTS: 250 });
    expect(sorted.status).toBe('SORTED');
    expect((await api.procurement.receipts())[0].net).toBe(12000);
  });

  it('TC-MP13-04 the rate approval, PO, GRN and bill views carry the slip net', async () => {
    const { id, approvalId } = await toApproved();
    const ap = getDb().approvals[approvalId];
    expect((ap.payload as ScrapRatePayload).netKg).toBe(12250);
    const d = await api.procurement.receipt(id);
    expect((await api.procurement.purchaseOrder(d.po!.id)).receipt?.net).toBe(12250);
    expect((await api.procurement.grn(d.grn!.id)).receipt?.net).toBe(12250);
    asRole('PO');
    const bill = await api.procurement.createBill(id);
    expect((await api.procurement.bill(bill.id)).receipt?.net).toBe(12250);
  });

  it('TC-MP13-05 tare cannot be recorded for a receipt whose slip is missing', async () => {
    const id = await toUnloaded();
    transact((db) => { db.weighSlips = {}; });
    asRole('WB');
    await expect(api.procurement.recordTare(id, 6200)).rejects.toMatchObject({ code: 'TARE_NOT_LESS_THAN_GROSS' });
  });
});

describe('MP-13 Demo data: receipts get slips, tonnage unchanged', () => {
  it('TC-MP13-10 every seeded receipt past gross has a linked slip, and no receipt stores a weight', () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const db = getDb();
    const rs = Object.values(db.scrapReceipts);
    expect(rs.length).toBeGreaterThan(100);
    for (const r of rs) {
      expect(Object.keys(r).filter((k) => WEIGHT_KEYS.includes(k))).toEqual([]);
      const s = receiptSlip(db, r.id);
      if (r.status === 'AT_GATE') expect(s).toBeUndefined();
      else expect(s, r.receiptNo).toMatchObject({ origin: 'SCRAP_RECEIPT', plant: r.plant, vehicleNo: r.vehicleNo, partyId: r.dealerId });
      if (s && r.gatePassId) expect(s.gatePassId).toBe(r.gatePassId);
    }
    const nos = Object.values(db.weighSlips ?? {}).filter((s) => s.origin === 'SCRAP_RECEIPT').map((s) => s.slipNo);
    expect(new Set(nos).size).toBe(nos.length);
  });

  it('TC-MP13-11 procurement, dashboard and report tonnage figures match the figures before the change', async () => {
    loadFixture('demo', { plant: 'PLX', role: 'PH' });
    const receipts = await api.procurement.receipts();
    const dealers = await api.procurement.dealers();
    const summary = await api.procurement.summary();
    const kpis = await api.dashboard.kpis();
    const purchases = await api.reports.purchases();
    const digest = {
      receipts: receipts.length,
      netKg: receipts.reduce((a, r) => a + (r.net ?? 0), 0),
      weighed: receipts.filter((r) => r.net !== undefined).length,
      dealerNetKg: dealers.reduce((a, d) => a + d.stats.netKg, 0),
      dealerAcceptedKg: dealers.reduce((a, d) => a + d.stats.acceptedKg, 0),
      approvedTodayKg: summary.approvedTodayKg,
      kpis: hash(kpis),
      purchases: hash(purchases),
    };
    expect(digest).toEqual(BASELINE);
  });
});

/**
 * Taken from the code before ticket 13 (receipt-held weights) on the same Demo data and clock. `purchases` was re-taken
 * when the demo gained its payment-hold bill (review fix: the Approved D-04 receipt is now billed); tonnage is unchanged.
 */
const BASELINE = { receipts: 184, netKg: 1840130, weighed: 181, dealerNetKg: 1840130, dealerAcceptedKg: 1721475, approvedTodayKg: 19022, kpis: 2207182256, purchases: 4238078382 };
